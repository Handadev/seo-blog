package com.wowinfo.web;

import com.wowinfo.service.TagService;
import com.wowinfo.web.dto.ContentResponse;
import com.wowinfo.web.dto.TagWithCountDto;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 공개 인기 태그 API (api-spec §4.9, X-17) — 무인증 GET. ISR 캐시 대상({@code posts} 무효화에 묶임).
 */
@RestController
@RequestMapping("/api/tags")
public class TagController {

    private final TagService tagService;

    public TagController(TagService tagService) {
        this.tagService = tagService;
    }

    /**
     * 인기 태그 — {@code sort=popular}(기본, 발행글 연결수 DESC)|{@code name}, {@code limit}(기본 20, 최대 50).
     * 발행글 0건 태그는 제외. 응답 {@code {content: [{id, slug, name, postCount}]}}.
     */
    @GetMapping
    public Mono<ResponseEntity<ContentResponse<TagWithCountDto>>> list(
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer limit) {
        return tagService.listPopular(sort, limit)
                .map(ContentResponse::of)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }
}
