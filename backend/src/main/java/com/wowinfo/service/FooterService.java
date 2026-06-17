package com.wowinfo.service;

import com.wowinfo.domain.FooterLink;
import com.wowinfo.repository.FooterGroupRepository;
import com.wowinfo.repository.FooterLinkRepository;
import com.wowinfo.repository.PageRepository;
import com.wowinfo.web.dto.PublicFooterColumnDto;
import com.wowinfo.web.dto.PublicPageDto;
import com.wowinfo.web.error.ApiException;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 공개 푸터·페이지 서비스 (M20.3) — 무인증 GET.
 * <p>
 * 푸터는 그룹/링크를 sort_order 순으로 조립해 {@code [{title, links:[{label, href}]}]} 로 낸다.
 * 링크 href 는 {@code pageSlug} 있으면 {@code /p/{slug}}, 아니면 {@code externalHref}. 페이지는
 * {@code published=true} 만 {@code {slug,title,body}} 로 노출(미존재/비공개 404).
 */
@Service
public class FooterService {

    private final FooterGroupRepository groupRepository;
    private final FooterLinkRepository linkRepository;
    private final PageRepository pageRepository;
    private final PageTokenResolver tokenResolver;

    public FooterService(FooterGroupRepository groupRepository,
                         FooterLinkRepository linkRepository,
                         PageRepository pageRepository,
                         PageTokenResolver tokenResolver) {
        this.groupRepository = groupRepository;
        this.linkRepository = linkRepository;
        this.pageRepository = pageRepository;
        this.tokenResolver = tokenResolver;
    }

    /**
     * 공개 푸터 — 그룹 순서대로 컬럼, 각 컬럼은 sort_order 순 링크. 링크는 단일 조회로 모아 그룹별로 접는다
     * (N+1 회피). 링크가 없는 그룹도 빈 {@code links} 로 노출(프론트가 렌더 판단).
     */
    public Mono<List<PublicFooterColumnDto>> getFooter() {
        Mono<List<FooterLink>> links = linkRepository
                .findAllByOrderByGroupIdAscSortOrderAscIdAsc().collectList();
        return links.flatMap(linkList -> {
            // group_id → 링크 목록(이미 sort_order 정렬됨).
            Map<Long, List<PublicFooterColumnDto.Link>> byGroup = new LinkedHashMap<>();
            for (FooterLink l : linkList) {
                byGroup.computeIfAbsent(l.getGroupId(), k -> new ArrayList<>())
                        .add(new PublicFooterColumnDto.Link(l.getLabel(), hrefOf(l)));
            }
            return groupRepository.findAllByOrderBySortOrderAscIdAsc()
                    .map(g -> new PublicFooterColumnDto(
                            g.getTitle(), byGroup.getOrDefault(g.getId(), List.of())))
                    .collectList();
        });
    }

    /**
     * 공개 페이지 — published=true 만. 미존재/비공개 404. 본문 토큰({@code {{siteName}}} 등)은
     * settings 값으로 치환·이스케이프해 내려준다(M21.2 — 관리 raw 와 분리, 공개만 resolve).
     */
    public Mono<PublicPageDto> getPage(String slug) {
        return pageRepository.findBySlug(slug)
                .filter(com.wowinfo.domain.Page::isPublished)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(p -> tokenResolver.resolve(p.getBody())
                        .defaultIfEmpty("")
                        .map(resolved -> new PublicPageDto(p.getSlug(), p.getTitle(), resolved)));
    }

    /** 내부 페이지면 /p/{slug}, 외부면 external_href 그대로. */
    private static String hrefOf(FooterLink l) {
        if (l.getPageSlug() != null && !l.getPageSlug().isBlank()) {
            return "/p/" + l.getPageSlug();
        }
        return l.getExternalHref();
    }
}
