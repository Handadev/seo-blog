package com.wowinfo.service.admin;

import com.wowinfo.domain.Tag;
import com.wowinfo.domain.projection.IdCount;
import com.wowinfo.repository.PostTagRepository;
import com.wowinfo.repository.TagRepository;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.web.dto.admin.taxonomy.AdminTagDto;
import com.wowinfo.web.dto.admin.taxonomy.TagMergeRequest;
import com.wowinfo.web.dto.admin.taxonomy.TagMergeResponse;
import com.wowinfo.web.dto.admin.taxonomy.TagWriteRequest;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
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
 * 태그 관리 서비스 (api-spec §5.5, data-model §4.5, T7.2) — SUPER_ADMIN 전용.
 * <p>
 * CRUD(?q= 검색) + 병합. name 중복 409, slug 미지정 시 name 기반 자동생성. 병합은 source 태그들의
 * post_tag 를 target 으로 재지정(복합 PK 충돌·중복 정리) 후 소스 태그 삭제 — 단일 트랜잭션. source==target
 * 422, 이력 로그 없음(D-2 MVP). 변경 후 {@link CacheInvalidationService#onListMetaChanged(String)} 를
 * 트랜잭션 커밋 이후 호출한다(목록계 무효화).
 */
@Service
public class TagAdminService {

    private final TagRepository tagRepository;
    private final PostTagRepository postTagRepository;
    private final CacheInvalidationService cacheInvalidation;
    private final TransactionalOperator tx;

    public TagAdminService(TagRepository tagRepository,
                           PostTagRepository postTagRepository,
                           CacheInvalidationService cacheInvalidation,
                           TransactionalOperator tx) {
        this.tagRepository = tagRepository;
        this.postTagRepository = postTagRepository;
        this.cacheInvalidation = cacheInvalidation;
        this.tx = tx;
    }

    /**
     * 태그 목록/검색 (§5.5 GET, screen-spec §5.8) — q 있으면 name ILIKE, 없으면 전체. name 가나다순 + postCount.
     * 글 수는 단일 GROUP BY 로 일괄 집계해 맵으로 접고 주입한다(N+1 회피).
     */
    public Flux<AdminTagDto> list(String q) {
        Flux<Tag> tags = (q == null || q.isBlank())
                ? tagRepository.findAllByOrderByNameAsc()
                // 사용자 입력의 % _ \ 는 리터럴로 취급(escapeLike + 쿼리의 ESCAPE '\') — 오매칭 방지.
                : tagRepository.searchByName("%" + escapeLike(q.trim()) + "%");
        return postCountMap().flatMapMany(map -> tags.map(t -> withCount(t, map)));
    }

    /** 태그 생성 (§5.5 POST) — name 중복 409, slug 미지정 시 name slugify. */
    public Mono<AdminTagDto> create(TagWriteRequest req) {
        validate(req);
        String name = req.name().trim();
        String slug = resolveSlug(req.slug(), name);
        return tagRepository.existsByName(name)
                .flatMap(dup -> {
                    if (dup) {
                        return Mono.<Tag>error(nameConflict());
                    }
                    return tagRepository.save(Tag.builder().slug(slug).name(name).build());
                })
                .flatMap(this::toAdminDto)
                .flatMap(this::invalidateThen);
    }

    /** 태그 수정 (§5.5 PUT) — slug·name 갱신. name/slug 중복(자기 제외) 409. */
    public Mono<AdminTagDto> update(Long id, TagWriteRequest req) {
        validate(req);
        String name = req.name().trim();
        String slug = resolveSlug(req.slug(), name);
        return tagRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> tagRepository.existsByNameExcludingId(name, id)
                        .flatMap(nameDup -> nameDup
                                ? Mono.<Boolean>error(nameConflict())
                                : tagRepository.existsBySlugExcludingId(slug, id))
                        .flatMap(slugDup -> {
                            if (slugDup) {
                                return Mono.<Tag>error(
                                        new ApiException(ErrorCode.CONFLICT, "이미 사용 중인 slug 입니다."));
                            }
                            existing.setSlug(slug);
                            existing.setName(name);
                            return tagRepository.save(existing);
                        }))
                .flatMap(this::toAdminDto)
                .flatMap(this::invalidateThen);
    }

    /** 태그 삭제 (§5.5 DELETE) — post_tag 연결 CASCADE. */
    public Mono<Void> delete(Long id) {
        return tagRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> tagRepository.deleteById(id).as(tx::transactional))
                .then(cacheInvalidation.onListMetaChanged("tag-merged"));
    }

    /**
     * 태그 병합 (§5.5 POST /merge) — sourceTagIds → targetTagId.
     * <p>
     * source 태그가 매달린 글의 post_tag 를 target 으로 갱신·중복 정리(복합 PK 충돌 방지) 후 소스 태그 삭제.
     * source==target(또는 source 에 target 포함) → 422. 모든 태그 실재 필요(404). affectedPosts 는 재지정
     * 전 distinct 글 수로 집계한다(삭제 후엔 source 행이 사라져 셀 수 없으므로 선집계).
     */
    public Mono<TagMergeResponse> merge(TagMergeRequest req) {
        if (req == null || req.targetTagId() == null
                || req.sourceTagIds() == null || req.sourceTagIds().isEmpty()) {
            throw validation(Map.of("sourceTagIds", "sourceTagIds·targetTagId 는 필수입니다."));
        }
        Long target = req.targetTagId();
        // 입력 순서 보존 + 중복 제거. source 에 target 이 섞이면 422(source==target).
        Set<Long> sources = new LinkedHashSet<>();
        for (Long sid : req.sourceTagIds()) {
            if (sid == null) {
                throw validation(Map.of("sourceTagIds", "null id 는 허용되지 않습니다."));
            }
            if (sid.equals(target)) {
                throw validation(Map.of("sourceTagIds", "source 와 target 이 동일할 수 없습니다."));
            }
            sources.add(sid);
        }
        List<Long> sourceList = new ArrayList<>(sources);

        // 모든 태그(소스 + 타깃) 실재 검증.
        List<Long> all = new ArrayList<>(sourceList);
        all.add(target);
        // 존재확인 read·affectedPosts 선집계·재지정·삭제를 모두 같은 트랜잭션 경계 안에 둔다(TOCTOU 방지)
        // — 검사~쓰기를 단일 스냅샷으로 묶어, 검사 후 동시 삭제로 인한 부분 적용/FK 위반/집계 오차를 막는다.
        Mono<TagMergeResponse> work = tagRepository.findAllById(all).count()
                .flatMap(found -> {
                    if (found != all.size()) {
                        return Mono.<TagMergeResponse>error(ApiException.resourceNotFound());
                    }
                    // affectedPosts 는 재지정 전 선집계(삭제 후 산정 불가).
                    return postTagRepository.countDistinctPostsByTagIds(sourceList)
                            .flatMap(affected -> postTagRepository.reassignTags(sourceList, target)
                                    .then(tagRepository.deleteAllById(sourceList))
                                    .thenReturn(new TagMergeResponse(target, sourceList.size(), affected)));
                });
        return work.as(tx::transactional)
                .flatMap(resp -> cacheInvalidation.onListMetaChanged("tag-merged").thenReturn(resp));
    }

    // ─────────────────────────────── 내부 ───────────────────────────────

    private Mono<AdminTagDto> invalidateThen(AdminTagDto dto) {
        return cacheInvalidation.onListMetaChanged("tag-merged").thenReturn(dto);
    }

    /** 단일 태그 → AdminTagDto(연결 글 수 단건 조회). 생성/수정 응답용. */
    private Mono<AdminTagDto> toAdminDto(Tag t) {
        return postTagRepository.countDistinctPostsByTagIds(List.of(t.getId()))
                .map(count -> new AdminTagDto(t.getId(), t.getSlug(), t.getName(),
                        count == null ? 0L : count));
    }

    /** tag_id → 연결 글 수 맵(단일 GROUP BY). 미존재 키는 0 으로 본다. */
    private Mono<Map<Long, Long>> postCountMap() {
        return postTagRepository.countPostsGroupedByTag()
                .collectMap(IdCount::id, ic -> ic.count() == null ? 0L : ic.count());
    }

    /** Tag + 글 수 맵 → AdminTagDto. */
    private static AdminTagDto withCount(Tag t, Map<Long, Long> counts) {
        return new AdminTagDto(t.getId(), t.getSlug(), t.getName(),
                counts.getOrDefault(t.getId(), 0L));
    }

    private static String resolveSlug(String requested, String name) {
        return (requested == null || requested.isBlank())
                ? Slugifier.slugify(name)
                : Slugifier.slugify(requested);
    }

    /**
     * LIKE/ILIKE 와일드카드 이스케이프 — 사용자 검색어의 {@code \ % _} 를 리터럴로 취급(쿼리의 ESCAPE '\' 동반).
     * 백슬래시를 먼저 치환해 뒤에 추가되는 이스케이프 백슬래시가 중복 처리되지 않게 한다(M2 PostRepositoryImpl 패턴).
     */
    private static String escapeLike(String input) {
        return input.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    private void validate(TagWriteRequest req) {
        if (req == null || req.name() == null || req.name().isBlank()) {
            throw validation(Map.of("name", "필수입니다."));
        }
    }

    private static ApiException nameConflict() {
        return new ApiException(ErrorCode.CONFLICT, "이미 사용 중인 태그 이름입니다.");
    }

    private static ApiException validation(Map<String, String> fields) {
        return ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), fields);
    }
}
