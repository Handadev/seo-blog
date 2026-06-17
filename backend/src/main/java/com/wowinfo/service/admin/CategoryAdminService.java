package com.wowinfo.service.admin;

import com.wowinfo.domain.Category;
import com.wowinfo.domain.Tag;
import com.wowinfo.domain.jsonb.HomeLayoutBlock;
import com.wowinfo.domain.jsonb.LayoutBlocks;
import com.wowinfo.domain.jsonb.StringList;
import com.wowinfo.domain.projection.IdCount;
import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.repository.TagRepository;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.web.dto.CategoryDto;
import com.wowinfo.web.dto.admin.taxonomy.AdminCategoryDto;
import com.wowinfo.web.dto.admin.taxonomy.CategoryOrderRequest;
import com.wowinfo.web.dto.admin.taxonomy.CategoryWriteRequest;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import com.wowinfo.web.mapper.CategoryMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 카테고리 관리 서비스 (api-spec §5.4, T7.1) — SUPER_ADMIN 전용.
 * <p>
 * CRUD + 원자적 재정렬(Q-API-6). {@code description} ≤300자(X-22), {@code subTags} 는 실재 tag.slug 만
 * 유지하는 화이트리스트(X-23). slug 중복 409, 글이 매달린 카테고리 삭제 409(category_id FK RESTRICT).
 * {@code color} 는 oklch 문자열(D-4 — category 가 진실). 모든 변경 후
 * {@link CacheInvalidationService#onListMetaChanged(String)} 를 트랜잭션 커밋 이후 호출한다(칩 색·순서·목록 영향).
 */
@Service
public class CategoryAdminService {

    private static final int DESCRIPTION_MAX = 300;

    private final CategoryRepository categoryRepository;
    private final TagRepository tagRepository;
    private final CacheInvalidationService cacheInvalidation;
    private final TransactionalOperator tx;
    private final LayoutBlockValidator blockValidator;

    public CategoryAdminService(CategoryRepository categoryRepository,
                                TagRepository tagRepository,
                                CacheInvalidationService cacheInvalidation,
                                TransactionalOperator tx,
                                LayoutBlockValidator blockValidator) {
        this.categoryRepository = categoryRepository;
        this.tagRepository = tagRepository;
        this.cacheInvalidation = cacheInvalidation;
        this.tx = tx;
        this.blockValidator = blockValidator;
    }

    /**
     * 카테고리 목록 (§5.4 GET, screen-spec §5.7) — sort_order, id 정렬 + postCount.
     * 글 수는 단일 GROUP BY 로 일괄 집계해 맵으로 접고 주입한다(N+1 회피).
     */
    public Flux<AdminCategoryDto> list() {
        Mono<Map<Long, Long>> counts = postCountMap();
        return counts.flatMapMany(map -> categoryRepository.findAllByOrderBySortOrderAscIdAsc()
                .map(c -> withCount(c, map)));
    }

    /** 카테고리 생성 (§5.4 POST) — slug 중복 409, subTags 화이트리스트 적용 후 저장. */
    public Mono<AdminCategoryDto> create(CategoryWriteRequest req) {
        validate(req);
        String slug = req.slug().trim();
        return categoryRepository.existsBySlug(slug)
                .flatMap(exists -> {
                    if (exists) {
                        return Mono.<Category>error(slugConflict());
                    }
                    return whitelistSubTags(req.subTags())
                            .flatMap(subTags -> {
                                Category category = Category.builder()
                                        .slug(slug)
                                        .name(req.name().trim())
                                        .color(req.color())
                                        .sortOrder(req.sortOrder() == null ? 0 : req.sortOrder())
                                        .description(emptyToNull(req.description()))
                                        .subTags(new StringList(subTags))
                                        .layout(layoutOf(req))
                                        .build();
                                return categoryRepository.save(category);
                            })
                            .as(tx::transactional);
                })
                .flatMap(this::toAdminDto)
                .flatMap(this::invalidateThen);
    }

    /** 카테고리 수정 (§5.4 PUT) — 색·순서·설명·subTags 갱신. slug 중복(자기 제외) 409. */
    public Mono<AdminCategoryDto> update(Long id, CategoryWriteRequest req) {
        validate(req);
        String slug = req.slug().trim();
        return categoryRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> categoryRepository.existsBySlugExcludingId(slug, id)
                        .flatMap(dup -> {
                            if (dup) {
                                return Mono.<Category>error(slugConflict());
                            }
                            return whitelistSubTags(req.subTags())
                                    .flatMap(subTags -> {
                                        existing.setSlug(slug);
                                        existing.setName(req.name().trim());
                                        existing.setColor(req.color());
                                        existing.setSortOrder(req.sortOrder() == null
                                                ? existing.getSortOrder() : req.sortOrder());
                                        existing.setDescription(emptyToNull(req.description()));
                                        existing.setSubTags(new StringList(subTags));
                                        existing.setLayout(layoutOf(req));
                                        return categoryRepository.save(existing);
                                    })
                                    .as(tx::transactional);
                        }))
                .flatMap(this::toAdminDto)
                .flatMap(this::invalidateThen);
    }

    /** 카테고리 삭제 (§5.4 DELETE) — 글이 매달려 있으면 409(RESTRICT). */
    public Mono<Void> delete(Long id) {
        return categoryRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> categoryRepository.countPostsByCategoryId(id))
                .flatMap(count -> {
                    if (count > 0) {
                        return Mono.error(new ApiException(ErrorCode.CONFLICT,
                                "글이 매달린 카테고리는 삭제할 수 없습니다. 글을 이동한 뒤 삭제해 주세요."));
                    }
                    return categoryRepository.deleteById(id).as(tx::transactional);
                })
                .then(cacheInvalidation.onListMetaChanged("category-updated"));
    }

    /**
     * 원자적 재정렬 (§5.4 비고, Q-API-6) — categoryIds 배열 순서대로 sort_order(0-based)를 일괄 갱신.
     * 단일 트랜잭션이라 일부만 반영되는 부분 적용이 없다. 모든 id 가 실재해야 한다(미존재 404).
     */
    public Mono<List<AdminCategoryDto>> reorder(CategoryOrderRequest req) {
        if (req == null || req.categoryIds() == null || req.categoryIds().isEmpty()) {
            throw validation(Map.of("categoryIds", "필수입니다."));
        }
        List<Long> ids = req.categoryIds();
        if (new LinkedHashSet<>(ids).size() != ids.size()) {
            throw validation(Map.of("categoryIds", "중복된 id 가 있습니다."));
        }
        // 존재확인 read 를 쓰기와 같은 트랜잭션 경계 안에 둔다(TOCTOU 방지) — 검사~갱신을 단일 스냅샷으로
        // 묶어 검사 후 동시 삭제로 인한 부분 적용/FK 위반을 막는다(Q-API-6 원자성 의도).
        Mono<List<AdminCategoryDto>> work = categoryRepository.findAllById(ids).count()
                .flatMap(found -> {
                    if (found != ids.size()) {
                        return Mono.<List<AdminCategoryDto>>error(ApiException.resourceNotFound());
                    }
                    Flux<Long> updates = Flux.range(0, ids.size())
                            .concatMap(idx -> categoryRepository.updateSortOrder(ids.get(idx), idx));
                    // 갱신 후 목록 + 글 수 일괄 집계(단일 GROUP BY) 를 같은 트랜잭션에서 조립.
                    return updates.then(postCountMap())
                            .flatMap(map -> categoryRepository.findAllByOrderBySortOrderAscIdAsc()
                                    .map(c -> withCount(c, map))
                                    .collectList());
                });
        return work.as(tx::transactional)
                .flatMap(dtos -> cacheInvalidation.onListMetaChanged("category-updated").thenReturn(dtos));
    }

    // ─────────────────────────────── 내부 ───────────────────────────────

    /** 변경 1건 후 목록계 캐시 무효화(커밋 이후) — 결과 DTO 그대로 전달. */
    private Mono<AdminCategoryDto> invalidateThen(AdminCategoryDto dto) {
        return cacheInvalidation.onListMetaChanged("category-updated").thenReturn(dto);
    }

    /** 단일 카테고리 → AdminCategoryDto(글 수 단건 조회). 생성/수정 응답용. */
    private Mono<AdminCategoryDto> toAdminDto(Category c) {
        return categoryRepository.countPostsByCategoryId(c.getId())
                .map(count -> withCount(c, count == null ? 0L : count));
    }

    /** category_id → 글 수 맵(단일 GROUP BY). 미존재 키는 0 으로 본다. */
    private Mono<Map<Long, Long>> postCountMap() {
        return categoryRepository.countPostsGroupedByCategory()
                .collectMap(IdCount::id, ic -> ic.count() == null ? 0L : ic.count());
    }

    /** Category + 글 수 맵 → AdminCategoryDto(공개 CategoryDto 필드 + postCount). */
    private static AdminCategoryDto withCount(Category c, Map<Long, Long> counts) {
        return withCount(c, counts.getOrDefault(c.getId(), 0L));
    }

    /** Category + 글 수 → AdminCategoryDto. CategoryMapper 와 동일 필드 매핑(layout 포함) + postCount. */
    private static AdminCategoryDto withCount(Category c, long postCount) {
        CategoryDto base = CategoryMapper.toDto(c);
        return new AdminCategoryDto(
                base.id(), base.slug(), base.name(), base.color(),
                base.sortOrder(), base.description(), base.subTags(), base.layout(), postCount);
    }

    /**
     * subTags 화이트리스트(X-23) — 요청 slug 중 실재 tag.slug 만 입력 순서·중복 제거하여 유지.
     * 빈/누락이면 빈 리스트. 전체 스캔 대신 요청 slug 만 {@code findBySlugIn} 으로 조회해 교집합을 만든다.
     */
    private Mono<List<String>> whitelistSubTags(List<String> requested) {
        if (requested == null || requested.isEmpty()) {
            return Mono.just(List.of());
        }
        // 입력 순서 보존 + 중복 제거.
        Set<String> ordered = new LinkedHashSet<>();
        for (String s : requested) {
            if (s != null && !s.isBlank()) {
                ordered.add(s.trim());
            }
        }
        if (ordered.isEmpty()) {
            return Mono.just(List.of());
        }
        return tagRepository.findBySlugIn(ordered)
                .map(Tag::getSlug)
                .collect(java.util.stream.Collectors.toSet())
                .map(existing -> {
                    List<String> kept = new ArrayList<>();
                    for (String s : ordered) {
                        if (existing.contains(s)) {
                            kept.add(s);
                        }
                    }
                    return kept;
                });
    }

    private void validate(CategoryWriteRequest req) {
        if (req == null || req.slug() == null || req.slug().isBlank()) {
            throw validation(Map.of("slug", "필수입니다."));
        }
        if (req.name() == null || req.name().isBlank()) {
            throw validation(Map.of("name", "필수입니다."));
        }
        if (req.description() != null && req.description().length() > DESCRIPTION_MAX) {
            throw validation(Map.of("description", "300자를 초과할 수 없습니다."));
        }
        // 카테고리 레이아웃 블록 — 홈빌더와 동일 검증(type allowlist·opts 화이트리스트). null/빈은 통과.
        blockValidator.validate(req.layout(), "layout");
    }

    /** 요청 layout(nullable) → LayoutBlocks 카리어. null/빈이면 빈 carrier. 검증은 {@link #validate} 가 선행. */
    private static LayoutBlocks layoutOf(CategoryWriteRequest req) {
        List<HomeLayoutBlock> blocks = req.layout();
        return (blocks == null || blocks.isEmpty()) ? LayoutBlocks.empty() : new LayoutBlocks(blocks);
    }

    private static String emptyToNull(String s) {
        return (s == null || s.isBlank()) ? null : s;
    }

    private static ApiException slugConflict() {
        return new ApiException(ErrorCode.CONFLICT, "이미 사용 중인 slug 입니다.");
    }

    private static ApiException validation(Map<String, String> fields) {
        return ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), fields);
    }
}
