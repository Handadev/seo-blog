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
 * 공개 카테고리 API (api-spec §4.5) — 무인증 GET. ISR 캐시 대상이라 {@code Cache-Control}(public) 부여.
 */
@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    private final CategoryService categoryService;

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    /** 전체 카테고리 — {@code sort_order, id} 정렬, {@code {content: [...]}}(color·description·subTags 포함). */
    @GetMapping
    public Mono<ResponseEntity<ContentResponse<CategoryDto>>> list() {
        return categoryService.listAll()
                .map(ContentResponse::of)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }
}
