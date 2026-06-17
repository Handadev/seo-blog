package com.wowinfo.service.admin;

import com.wowinfo.domain.FooterGroup;
import com.wowinfo.domain.FooterLink;
import com.wowinfo.repository.FooterGroupRepository;
import com.wowinfo.repository.FooterLinkRepository;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.web.dto.admin.footer.AdminFooterGroupDto;
import com.wowinfo.web.dto.admin.footer.AdminFooterLinkDto;
import com.wowinfo.web.dto.admin.footer.FooterGroupWriteRequest;
import com.wowinfo.web.dto.admin.footer.FooterLinkWriteRequest;
import com.wowinfo.web.dto.admin.footer.ReorderRequest;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 푸터 메뉴 관리 서비스 (M20.3, EDITOR↑) — 그룹(대분류)·링크 CRUD + 원자적 재정렬.
 * <p>
 * 링크는 {@code pageSlug}/{@code externalHref} 중 정확히 하나(422). 그룹 삭제 시 링크는 DB CASCADE 로 함께
 * 삭제된다. 재정렬은 카테고리({@code CategoryAdminService.reorder}) 패턴 재사용 — 존재확인을 쓰기와 같은
 * 트랜잭션 경계에 두어 부분 적용을 막는다. 변경 후 푸터가 전 페이지 레이아웃에 노출되므로
 * {@link CacheInvalidationService#invalidateAll}("footer-saved")로 무효화한다.
 */
@Service
public class FooterAdminService {

    private static final int GROUP_TITLE_MAX = 80;
    private static final int LABEL_MAX = 80;
    private static final int PAGE_SLUG_MAX = 120;

    private final FooterGroupRepository groupRepository;
    private final FooterLinkRepository linkRepository;
    private final CacheInvalidationService cacheInvalidation;
    private final TransactionalOperator tx;

    public FooterAdminService(FooterGroupRepository groupRepository,
                              FooterLinkRepository linkRepository,
                              CacheInvalidationService cacheInvalidation,
                              TransactionalOperator tx) {
        this.groupRepository = groupRepository;
        this.linkRepository = linkRepository;
        this.cacheInvalidation = cacheInvalidation;
        this.tx = tx;
    }

    // ─────────────────────────────── 그룹 ───────────────────────────────

    public Flux<AdminFooterGroupDto> listGroups() {
        return groupRepository.findAllByOrderBySortOrderAscIdAsc().map(FooterAdminService::toGroupDto);
    }

    public Mono<AdminFooterGroupDto> createGroup(FooterGroupWriteRequest req) {
        validateGroup(req);
        FooterGroup group = FooterGroup.builder()
                .title(req.title().trim())
                .sortOrder(req.sortOrder() == null ? 0 : req.sortOrder())
                .build();
        return groupRepository.save(group).as(tx::transactional)
                .map(FooterAdminService::toGroupDto).flatMap(this::invalidateThenGroup);
    }

    public Mono<AdminFooterGroupDto> updateGroup(Long id, FooterGroupWriteRequest req) {
        validateGroup(req);
        return groupRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> {
                    existing.setTitle(req.title().trim());
                    existing.setSortOrder(req.sortOrder() == null ? existing.getSortOrder() : req.sortOrder());
                    return groupRepository.save(existing).as(tx::transactional);
                })
                .map(FooterAdminService::toGroupDto).flatMap(this::invalidateThenGroup);
    }

    /** 그룹 삭제 — 자식 링크는 DB CASCADE 로 함께 삭제. 204. */
    public Mono<Void> deleteGroup(Long id) {
        return groupRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> groupRepository.deleteById(id).as(tx::transactional))
                .then(cacheInvalidation.invalidateAll("footer-group-deleted"));
    }

    /** 그룹 원자적 재정렬 — ids 순서대로 sort_order(0-based) 일괄 갱신. 미존재 404, 부분 적용 없음. */
    public Mono<List<AdminFooterGroupDto>> reorderGroups(ReorderRequest req) {
        List<Long> ids = requireIds(req);
        Mono<List<AdminFooterGroupDto>> work = groupRepository.findAllById(ids).count()
                .flatMap(found -> {
                    if (found != ids.size()) {
                        return Mono.<List<AdminFooterGroupDto>>error(ApiException.resourceNotFound());
                    }
                    Flux<Long> updates = Flux.range(0, ids.size())
                            .concatMap(idx -> groupRepository.updateSortOrder(ids.get(idx), idx));
                    return updates.thenMany(groupRepository.findAllByOrderBySortOrderAscIdAsc())
                            .map(FooterAdminService::toGroupDto).collectList();
                });
        return work.as(tx::transactional)
                .flatMap(dtos -> cacheInvalidation.invalidateAll("footer-reordered").thenReturn(dtos));
    }

    // ─────────────────────────────── 링크 ───────────────────────────────

    public Flux<AdminFooterLinkDto> listLinks(Long groupId) {
        Flux<FooterLink> source = groupId == null
                ? linkRepository.findAllByOrderByGroupIdAscSortOrderAscIdAsc()
                : linkRepository.findByGroupIdOrderBySortOrderAscIdAsc(groupId);
        return source.map(FooterAdminService::toLinkDto);
    }

    public Mono<AdminFooterLinkDto> createLink(FooterLinkWriteRequest req) {
        validateLink(req);
        return groupRepository.existsById(req.groupId()).flatMap(exists -> {
            if (!exists) {
                return Mono.<FooterLink>error(ApiException.resourceNotFound());
            }
            FooterLink link = FooterLink.builder()
                    .groupId(req.groupId())
                    .label(req.label().trim())
                    .pageSlug(emptyToNull(req.pageSlug()))
                    .externalHref(emptyToNull(req.externalHref()))
                    .sortOrder(req.sortOrder() == null ? 0 : req.sortOrder())
                    .build();
            return linkRepository.save(link).as(tx::transactional);
        }).map(FooterAdminService::toLinkDto).flatMap(this::invalidateThenLink);
    }

    public Mono<AdminFooterLinkDto> updateLink(Long id, FooterLinkWriteRequest req) {
        validateLink(req);
        return linkRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> groupRepository.existsById(req.groupId()).flatMap(exists -> {
                    if (!exists) {
                        return Mono.<FooterLink>error(ApiException.resourceNotFound());
                    }
                    existing.setGroupId(req.groupId());
                    existing.setLabel(req.label().trim());
                    existing.setPageSlug(emptyToNull(req.pageSlug()));
                    existing.setExternalHref(emptyToNull(req.externalHref()));
                    existing.setSortOrder(req.sortOrder() == null ? existing.getSortOrder() : req.sortOrder());
                    return linkRepository.save(existing).as(tx::transactional);
                }))
                .map(FooterAdminService::toLinkDto).flatMap(this::invalidateThenLink);
    }

    public Mono<Void> deleteLink(Long id) {
        return linkRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(existing -> linkRepository.deleteById(id).as(tx::transactional))
                .then(cacheInvalidation.invalidateAll("footer-link-deleted"));
    }

    /** 링크 원자적 재정렬 — ids 순서대로 sort_order 일괄 갱신. 한 그룹 내 호출 전제. 미존재 404. */
    public Mono<List<AdminFooterLinkDto>> reorderLinks(ReorderRequest req) {
        List<Long> ids = requireIds(req);
        Mono<List<AdminFooterLinkDto>> work = linkRepository.findAllById(ids).count()
                .flatMap(found -> {
                    if (found != ids.size()) {
                        return Mono.<List<AdminFooterLinkDto>>error(ApiException.resourceNotFound());
                    }
                    Flux<Long> updates = Flux.range(0, ids.size())
                            .concatMap(idx -> linkRepository.updateSortOrder(ids.get(idx), idx));
                    return updates.thenMany(linkRepository.findAllById(ids))
                            .map(FooterAdminService::toLinkDto).collectList();
                });
        return work.as(tx::transactional)
                .flatMap(dtos -> cacheInvalidation.invalidateAll("footer-reordered").thenReturn(dtos));
    }

    // ─────────────────────────────── 내부 ───────────────────────────────

    private Mono<AdminFooterGroupDto> invalidateThenGroup(AdminFooterGroupDto dto) {
        return cacheInvalidation.invalidateAll("footer-saved").thenReturn(dto);
    }

    private Mono<AdminFooterLinkDto> invalidateThenLink(AdminFooterLinkDto dto) {
        return cacheInvalidation.invalidateAll("footer-saved").thenReturn(dto);
    }

    private List<Long> requireIds(ReorderRequest req) {
        if (req == null || req.ids() == null || req.ids().isEmpty()) {
            throw validation(Map.of("ids", "필수입니다."));
        }
        List<Long> ids = req.ids();
        if (new LinkedHashSet<>(ids).size() != ids.size()) {
            throw validation(Map.of("ids", "중복된 id 가 있습니다."));
        }
        return ids;
    }

    private void validateGroup(FooterGroupWriteRequest req) {
        if (req == null || req.title() == null || req.title().isBlank()) {
            throw validation(Map.of("title", "필수입니다."));
        }
        if (req.title().trim().length() > GROUP_TITLE_MAX) {
            throw validation(Map.of("title", "80자를 초과할 수 없습니다."));
        }
    }

    /** 링크 검증 — label 필수, page_slug/external_href 중 정확히 하나(둘 다/둘 다 없음 422). */
    private void validateLink(FooterLinkWriteRequest req) {
        if (req == null || req.groupId() == null) {
            throw validation(Map.of("groupId", "필수입니다."));
        }
        if (req.label() == null || req.label().isBlank()) {
            throw validation(Map.of("label", "필수입니다."));
        }
        if (req.label().trim().length() > LABEL_MAX) {
            throw validation(Map.of("label", "80자를 초과할 수 없습니다."));
        }
        boolean hasPage = req.pageSlug() != null && !req.pageSlug().isBlank();
        boolean hasHref = req.externalHref() != null && !req.externalHref().isBlank();
        if (hasPage == hasHref) {
            throw validation(Map.of("href",
                    "pageSlug 와 externalHref 중 정확히 하나만 지정해야 합니다."));
        }
        if (hasPage && req.pageSlug().trim().length() > PAGE_SLUG_MAX) {
            throw validation(Map.of("pageSlug", "120자를 초과할 수 없습니다."));
        }
        // externalHref 스킴 화이트리스트 — HtmlSanitizer.isAllowedLinkHref 정책과 정합
        // (http(s)/mailto/내부경로(/)/앵커(#)만). javascript: 등 위험 스킴은 422 로 거부.
        if (hasHref && !isAllowedExternalHref(req.externalHref().trim())) {
            throw validation(Map.of("externalHref",
                    "http(s)://·mailto:·내부경로(/)·앵커(#) 만 허용됩니다."));
        }
    }

    /** externalHref 허용 스킴 검사 — HtmlSanitizer.isAllowedLinkHref 와 동일 정책. */
    private static boolean isAllowedExternalHref(String href) {
        if (href.startsWith("/") || href.startsWith("#")) {
            return true;
        }
        String lower = href.toLowerCase(Locale.ROOT);
        return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("mailto:");
    }

    private static String emptyToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private static AdminFooterGroupDto toGroupDto(FooterGroup g) {
        return new AdminFooterGroupDto(g.getId(), g.getTitle(), g.getSortOrder());
    }

    private static AdminFooterLinkDto toLinkDto(FooterLink l) {
        return new AdminFooterLinkDto(l.getId(), l.getGroupId(), l.getLabel(),
                l.getPageSlug(), l.getExternalHref(), l.getSortOrder());
    }

    private static ApiException validation(Map<String, String> fields) {
        return ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), fields);
    }
}
