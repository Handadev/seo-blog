package com.wowinfo.web;

import com.wowinfo.service.PostService;
import com.wowinfo.web.dto.ContentResponse;
import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.dto.PostSummary;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 공개 글 API (api-spec §4.1·§4.2·§4.4) — 무인증 GET. 응답에 {@code Cache-Control} 부여(상위 캐시).
 */
@RestController
@RequestMapping("/api/posts")
public class PostController {

    private final PostService postService;

    public PostController(PostService postService) {
        this.postService = postService;
    }

    /**
     * 글 목록 (§4.1) — 필터(category/type/tag)·정렬(latest|popular|title|rating)·페이징.
     * 잘못된 enum 값·rating+REVIEW 미조합 → 422(서비스). 미존재 category/tag 필터 → 빈 목록 200.
     */
    @GetMapping
    public Mono<ResponseEntity<PageResponse<PostSummary>>> list(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String tag,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return postService.list(category, type, tag, sort, page, size)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }

    /**
     * 인기 랭킹 (§4.4) — view_count DESC, PUBLISHED 발행글만. {@code {content: PostSummary[]}}.
     * limit 1~12(범위 밖 422). 시간 기반 revalidate 권장 → 5분 캐시.
     */
    @GetMapping("/ranking")
    public Mono<ResponseEntity<ContentResponse<PostSummary>>> ranking(
            @RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String category) {
        return postService.ranking(limit, category)
                .map(list -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_RANKING)
                        .body(ContentResponse.of(list)));
    }

    /**
     * 글 상세 (§4.2) — PUBLISHED 발행글만. DRAFT·예약·미존재 → 404 POST_NOT_FOUND(서비스).
     * 한글 slug 는 Spring 이 path 변수를 디코딩한 상태로 전달한다. ISR 대상 → Cache-Control 부여.
     */
    @GetMapping("/{slug}")
    public Mono<ResponseEntity<PostDetail>> detail(@PathVariable String slug) {
        return postService.detail(slug)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }
}
