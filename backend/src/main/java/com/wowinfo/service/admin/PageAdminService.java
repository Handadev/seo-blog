package com.wowinfo.service.admin;

import com.wowinfo.domain.Page;
import com.wowinfo.repository.PageRepository;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.service.sanitize.HtmlSanitizer;
import com.wowinfo.web.dto.admin.page.AdminPageDto;
import com.wowinfo.web.dto.admin.page.PageWriteRequest;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.OffsetDateTime;
import java.util.Map;

/**
 * 일반 페이지 관리 서비스 (M20.3, EDITOR↑) — 공개 라우트 {@code /p/{slug}} 의 CMS.
 * <p>
 * CRUD. {@code body} 는 저장/수정 시 {@link HtmlSanitizer} 통과(저장 XSS 차단 — 글 본문과 동일 1차 게이트).
 * slug 중복 409, title ≤200·slug ≤120 검증. 변경 후 푸터/페이지가 전 페이지 레이아웃에 노출되므로
 * {@link CacheInvalidationService#invalidateAll}("page-saved")로 무효화한다(설정 저장과 동일 정책).
 */
@Service
public class PageAdminService {

    private static final int SLUG_MAX = 120;
    private static final int TITLE_MAX = 200;

    private final PageRepository pageRepository;
    private final HtmlSanitizer htmlSanitizer;
    private final CacheInvalidationService cacheInvalidation;
    private final TransactionalOperator tx;

    public PageAdminService(PageRepository pageRepository,
                            HtmlSanitizer htmlSanitizer,
                            CacheInvalidationService cacheInvalidation,
                            TransactionalOperator tx) {
        this.pageRepository = pageRepository;
        this.htmlSanitizer = htmlSanitizer;
        this.cacheInvalidation = cacheInvalidation;
        this.tx = tx;
    }

    /** 관리 목록 (sort_order, id 정렬) — 상태 무관 전체. */
    public Flux<AdminPageDto> list() {
        return pageRepository.findAllByOrderBySortOrderAscIdAsc().map(PageAdminService::toDto);
    }

    /** 단건 조회 — 미존재 404. */
    public Mono<AdminPageDto> get(Long id) {
        return pageRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .map(PageAdminService::toDto);
    }

    /** 생성 — slug 중복 409, body 살균 후 저장. */
    public Mono<AdminPageDto> create(PageWriteRequest req) {
        validate(req);
        String slug = req.slug().trim();
        OffsetDateTime now = OffsetDateTime.now();
        return pageRepository.existsBySlug(slug).flatMap(exists -> {
            if (exists) {
                return Mono.<Page>error(slugConflict());
            }
            Page page = Page.builder()
                    .slug(slug)
                    .title(req.title().trim())
                    .body(htmlSanitizer.sanitize(req.body() == null ? "" : req.body()))
                    .sortOrder(req.sortOrder() == null ? 0 : req.sortOrder())
                    .published(req.published() == null || req.published())
                    .createdAt(now)
                    .updatedAt(now)
                    .build();
            return pageRepository.save(page).as(tx::transactional);
        }).map(PageAdminService::toDto).flatMap(this::invalidateThen);
    }

    /**
     * 수정 — slug 중복(자기 제외) 409, body 살균, updated_at 갱신.
     * <p>
     * 시스템 페이지(M21.2)는 slug·system 변경을 금지한다(요청값 무시 — 기존값 유지). 본문·title·published 는
     * 수정 허용. 따라서 시스템 페이지는 slug 가 절대 바뀌지 않아 slug 중복 검사도 자기 자신뿐이라 통과한다.
     */
    public Mono<AdminPageDto> update(Long id, PageWriteRequest req) {
        validate(req);
        String slug = req.slug().trim();
        return pageRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> {
                    // 시스템 페이지는 slug 변경 무시(기존 slug 고정) — 중복 검사도 자기 자신만이라 통과.
                    String effectiveSlug = existing.isSystem() ? existing.getSlug() : slug;
                    return pageRepository.existsBySlugAndIdNot(effectiveSlug, id).flatMap(dup -> {
                        if (dup) {
                            return Mono.<Page>error(slugConflict());
                        }
                        existing.setSlug(effectiveSlug);
                        existing.setTitle(req.title().trim());
                        existing.setBody(htmlSanitizer.sanitize(req.body() == null ? "" : req.body()));
                        existing.setSortOrder(req.sortOrder() == null ? existing.getSortOrder() : req.sortOrder());
                        existing.setPublished(req.published() == null ? existing.isPublished() : req.published());
                        // system 은 요청으로 바꿀 수 없다(불변) — existing.isSystem() 유지.
                        existing.setUpdatedAt(OffsetDateTime.now());
                        return pageRepository.save(existing).as(tx::transactional);
                    });
                })
                .map(PageAdminService::toDto).flatMap(this::invalidateThen);
    }

    /**
     * 삭제 — 204. 시스템 페이지(M21.2)는 삭제 금지(409 — 법적/소개 페이지 보호).
     * footer_link.page_slug 는 FK 가 아니라 깨진 내부 링크는 공개 조립에서 빈 href 로 흡수.
     */
    public Mono<Void> delete(Long id) {
        return pageRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> {
                    if (existing.isSystem()) {
                        return Mono.<Void>error(new ApiException(ErrorCode.CONFLICT,
                                "시스템 페이지는 삭제할 수 없습니다."));
                    }
                    return pageRepository.deleteById(id).as(tx::transactional);
                })
                .then(cacheInvalidation.invalidateAll("page-deleted"));
    }

    // ─────────────────────────────── 내부 ───────────────────────────────

    private Mono<AdminPageDto> invalidateThen(AdminPageDto dto) {
        return cacheInvalidation.invalidateAll("page-saved").thenReturn(dto);
    }

    private void validate(PageWriteRequest req) {
        if (req == null || req.slug() == null || req.slug().isBlank()) {
            throw validation(Map.of("slug", "필수입니다."));
        }
        if (req.slug().trim().length() > SLUG_MAX) {
            throw validation(Map.of("slug", "120자를 초과할 수 없습니다."));
        }
        if (req.title() == null || req.title().isBlank()) {
            throw validation(Map.of("title", "필수입니다."));
        }
        if (req.title().trim().length() > TITLE_MAX) {
            throw validation(Map.of("title", "200자를 초과할 수 없습니다."));
        }
    }

    private static AdminPageDto toDto(Page p) {
        return new AdminPageDto(p.getId(), p.getSlug(), p.getTitle(), p.getBody(),
                p.getSortOrder(), p.isPublished(), p.isSystem(), p.getCreatedAt(), p.getUpdatedAt());
    }

    private static ApiException slugConflict() {
        return new ApiException(ErrorCode.CONFLICT, "이미 사용 중인 slug 입니다.");
    }

    private static ApiException validation(Map<String, String> fields) {
        return ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), fields);
    }
}
