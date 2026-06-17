package com.wowinfo.web;

import com.wowinfo.service.admin.PageAdminService;
import com.wowinfo.web.dto.admin.page.AdminPageDto;
import com.wowinfo.web.dto.admin.page.PageWriteRequest;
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
 * 관리자 페이지 API (M20.3) — EDITOR↑(SecurityConfig 강제), 응답은 no-store.
 * body 살균·slug 중복 409 는 {@link PageAdminService} 가 책임진다.
 */
@RestController
@RequestMapping("/api/admin/pages")
public class PageAdminController {

    private final PageAdminService pageAdminService;

    public PageAdminController(PageAdminService pageAdminService) {
        this.pageAdminService = pageAdminService;
    }

    @GetMapping
    public Mono<ResponseEntity<List<AdminPageDto>>> list() {
        return pageAdminService.list().collectList()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE).body(body));
    }

    @GetMapping("/{id}")
    public Mono<ResponseEntity<AdminPageDto>> get(@PathVariable Long id) {
        return pageAdminService.get(id)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE).body(body));
    }

    @PostMapping
    public Mono<ResponseEntity<AdminPageDto>> create(@RequestBody PageWriteRequest req) {
        return pageAdminService.create(req)
                .map(dto -> ResponseEntity.created(URI.create("/api/admin/pages/" + dto.id()))
                        .cacheControl(CacheControlHeaders.NO_STORE).body(dto));
    }

    @PutMapping("/{id}")
    public Mono<ResponseEntity<AdminPageDto>> update(@PathVariable Long id,
                                                     @RequestBody PageWriteRequest req) {
        return pageAdminService.update(id, req)
                .map(dto -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE).body(dto));
    }

    @DeleteMapping("/{id}")
    public Mono<ResponseEntity<Void>> delete(@PathVariable Long id) {
        return pageAdminService.delete(id)
                .thenReturn(ResponseEntity.noContent()
                        .cacheControl(CacheControlHeaders.NO_STORE).<Void>build());
    }
}
