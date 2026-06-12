package com.wowinfo.web;

import com.wowinfo.service.SearchService;
import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.dto.PostSummary;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 검색 API (api-spec §4.6) — 무인증 GET. 동적 렌더라 {@code Cache-Control: no-store}(§1.8·9.3).
 */
@RestController
@RequestMapping("/api/search")
public class SearchController {

    private final SearchService searchService;

    public SearchController(SearchService searchService) {
        this.searchService = searchService;
    }

    /**
     * 검색 (§4.6) — q(title·body ILIKE)·tag 중 최소 1개 필수(둘 다 없으면 422).
     * 정렬 relevance(기본)|latest|popular. 페이징. PUBLISHED 만.
     */
    @GetMapping
    public Mono<ResponseEntity<PageResponse<PostSummary>>> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String tag,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return searchService.search(q, tag, sort, page, size)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }
}
