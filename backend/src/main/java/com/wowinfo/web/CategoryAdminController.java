package com.wowinfo.web;

import com.wowinfo.service.admin.CategoryAdminService;
import com.wowinfo.web.dto.admin.taxonomy.AdminCategoryDto;
import com.wowinfo.web.dto.admin.taxonomy.CategoryOrderRequest;
import com.wowinfo.web.dto.admin.taxonomy.CategoryWriteRequest;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.util.List;

/**
 * 관리자 카테고리 API (api-spec §5.4, T7.1) — SUPER_ADMIN 전용(SecurityConfig 권위 강제), 응답은 no-store.
 * <p>
 * CRUD + 원자적 재정렬(PUT /order, Q-API-6). 검증·캐시 무효화는 {@link CategoryAdminService} 가 책임진다.
 * {@code /order} 는 {@code /{id}} 보다 먼저 선언해 더 구체적인 경로가 우선 매핑되게 한다.
 */
@RestController
@RequestMapping("/api/admin/categories")
public class CategoryAdminController {

    private final CategoryAdminService categoryAdminService;

    public CategoryAdminController(CategoryAdminService categoryAdminService) {
        this.categoryAdminService = categoryAdminService;
    }

    /** 카테고리 목록 (§5.4 GET) — 200, no-store. */
    @GetMapping
    public Mono<ResponseEntity<List<AdminCategoryDto>>> list() {
        return categoryAdminService.list().collectList()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 카테고리 생성 (§5.4 POST) — 201 + Location. */
    @PostMapping
    public Mono<ResponseEntity<AdminCategoryDto>> create(@RequestBody CategoryWriteRequest req) {
        return categoryAdminService.create(req)
                .map(dto -> ResponseEntity.created(URI.create("/api/admin/categories/" + dto.id()))
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(dto));
    }

    /** 카테고리 원자적 재정렬 (§5.4 비고, Q-API-6) — 200, 갱신된 목록. {id} 보다 먼저 매핑. */
    @PutMapping("/order")
    public Mono<ResponseEntity<List<AdminCategoryDto>>> reorder(@RequestBody CategoryOrderRequest req) {
        return categoryAdminService.reorder(req)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 카테고리 수정 (§5.4 PUT) — 200. */
    @PutMapping("/{id}")
    public Mono<ResponseEntity<AdminCategoryDto>> update(@PathVariable Long id,
                                                    @RequestBody CategoryWriteRequest req) {
        return categoryAdminService.update(id, req)
                .map(dto -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(dto));
    }

    /** 카테고리 삭제 (§5.4 DELETE) — 204(글 매달림 시 409). */
    @DeleteMapping("/{id}")
    public Mono<ResponseEntity<Void>> delete(@PathVariable Long id) {
        return categoryAdminService.delete(id)
                .thenReturn(ResponseEntity.noContent()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .<Void>build());
    }
}
