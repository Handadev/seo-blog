package com.wowinfo.web;

import com.wowinfo.service.CategoryService;
import com.wowinfo.web.dto.CategoryDto;
import com.wowinfo.web.dto.ContentResponse;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 공개 리뷰 API (M22) — 무인증 GET.
 * <p>
 * 리뷰 허브 탭을 데이터 기반으로 구성하기 위한 엔드포인트. 리뷰는 글 유형(REVIEW)이지 카테고리가 아니므로(X-32),
 * 발행된 리뷰가 1건 이상 있는 카테고리만 {@link CategoryDto} 로 노출한다(스키마 변경 없음). ISR 캐시 대상이라
 * {@code Cache-Control}(public) 부여. 리뷰 발행 시 프론트가 'posts' 태그로 무효화한다.
 */
@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    private final CategoryService categoryService;

    public ReviewController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    /** 발행된 리뷰를 가진 카테고리 — {@code sort_order, id} 정렬, {@code {content: [...]}}. 빈 배열 가능. */
    @GetMapping("/categories")
    public Mono<ResponseEntity<ContentResponse<CategoryDto>>> reviewCategories() {
        return categoryService.listWithReviews()
                .map(ContentResponse::of)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }
}
