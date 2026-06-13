package com.wowinfo.web;

import com.wowinfo.service.admin.TagAdminService;
import com.wowinfo.web.dto.admin.taxonomy.AdminTagDto;
import com.wowinfo.web.dto.admin.taxonomy.TagMergeRequest;
import com.wowinfo.web.dto.admin.taxonomy.TagMergeResponse;
import com.wowinfo.web.dto.admin.taxonomy.TagWriteRequest;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.util.List;

/**
 * 관리자 태그 API (api-spec §5.5, T7.2) — SUPER_ADMIN 전용(SecurityConfig 권위 강제), 응답은 no-store.
 * <p>
 * CRUD(?q= 검색) + 병합(POST /merge). 검증·병합·캐시 무효화는 {@link TagAdminService} 가 책임진다.
 * {@code /merge} 는 {@code /{id}} 보다 먼저 선언해 더 구체적인 경로가 우선 매핑되게 한다.
 */
@RestController
@RequestMapping("/api/admin/tags")
public class TagAdminController {

    private final TagAdminService tagAdminService;

    public TagAdminController(TagAdminService tagAdminService) {
        this.tagAdminService = tagAdminService;
    }

    /** 태그 목록/검색 (§5.5 GET) — q 선택, 200, no-store. */
    @GetMapping
    public Mono<ResponseEntity<List<AdminTagDto>>> list(@RequestParam(required = false) String q) {
        return tagAdminService.list(q).collectList()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 태그 생성 (§5.5 POST) — 201 + Location. */
    @PostMapping
    public Mono<ResponseEntity<AdminTagDto>> create(@RequestBody TagWriteRequest req) {
        return tagAdminService.create(req)
                .map(dto -> ResponseEntity.created(URI.create("/api/admin/tags/" + dto.id()))
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(dto));
    }

    /** 태그 병합 (§5.5 POST /merge) — 200 {targetTagId, mergedCount, affectedPosts}. {id} 보다 먼저 매핑. */
    @PostMapping("/merge")
    public Mono<ResponseEntity<TagMergeResponse>> merge(@RequestBody TagMergeRequest req) {
        return tagAdminService.merge(req)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 태그 수정 (§5.5 PUT) — 200. */
    @PutMapping("/{id}")
    public Mono<ResponseEntity<AdminTagDto>> update(@PathVariable Long id,
                                               @RequestBody TagWriteRequest req) {
        return tagAdminService.update(id, req)
                .map(dto -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(dto));
    }

    /** 태그 삭제 (§5.5 DELETE) — 204(연결 CASCADE). */
    @DeleteMapping("/{id}")
    public Mono<ResponseEntity<Void>> delete(@PathVariable Long id) {
        return tagAdminService.delete(id)
                .thenReturn(ResponseEntity.noContent()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .<Void>build());
    }
}
