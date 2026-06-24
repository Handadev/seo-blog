package com.wowinfo.web;

import com.wowinfo.service.admin.AdminPostService;
import com.wowinfo.service.preview.PreviewTokenService;
import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.dto.admin.post.AdminPostSummary;
import com.wowinfo.web.dto.admin.post.DashboardStats;
import com.wowinfo.web.dto.admin.post.PostWriteRequest;
import com.wowinfo.web.dto.admin.post.PreviewTokenResponse;
import com.wowinfo.web.dto.admin.post.SlugCheckResponse;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.HttpStatus;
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

/**
 * 관리자 글 API (api-spec §5.1·§7.3) — 전부 EDITOR↑ 인증(SecurityConfig 권위 강제), 응답은 no-store.
 * <p>
 * 글 CRUD(§5.1.1~3) · 관리자 목록·단건(§5.1.4~5) · slug-check·dashboard(§7.3) · 프리뷰 토큰 발급(§5.1.6).
 * 본문 살균·read_minutes·상태전이·캐시 무효화는 서비스({@link AdminPostService})가 책임진다.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminPostController {

    private final AdminPostService adminPostService;
    private final PreviewTokenService previewTokenService;

    public AdminPostController(AdminPostService adminPostService,
                              PreviewTokenService previewTokenService) {
        this.adminPostService = adminPostService;
        this.previewTokenService = previewTokenService;
    }

    /** 글 작성 (§5.1.1) — 201 + Location, 생성된 PostDetail. */
    @PostMapping("/posts")
    public Mono<ResponseEntity<PostDetail>> create(@RequestBody PostWriteRequest req) {
        return adminPostService.create(req)
                .map(detail -> ResponseEntity.created(URI.create("/api/admin/posts/" + detail.id()))
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(detail));
    }

    /** 글 수정 (§5.1.2) — 200, 갱신된 PostDetail. */
    @PutMapping("/posts/{id}")
    public Mono<ResponseEntity<PostDetail>> update(@PathVariable Long id,
                                                   @RequestBody PostWriteRequest req) {
        return adminPostService.update(id, req)
                .map(detail -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(detail));
    }

    /** 글 삭제 (§5.1.3) — 204 No Content. */
    @DeleteMapping("/posts/{id}")
    public Mono<ResponseEntity<Void>> delete(@PathVariable Long id) {
        return adminPostService.delete(id)
                .thenReturn(ResponseEntity.noContent()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .<Void>build());
    }

    /**
     * slug 중복 확인 (§7.3) — 더 구체적 경로라 {id} 보다 먼저 매핑된다.
     * excludeId: 편집 중인 글 자신은 충돌에서 제외(임시저장 등으로 이미 저장된 글의 자기 slug 오탐 방지).
     */
    @GetMapping("/posts/slug-check")
    public Mono<ResponseEntity<SlugCheckResponse>> slugCheck(
            @RequestParam String slug,
            @RequestParam(required = false) Long excludeId) {
        return adminPostService.slugCheck(slug, excludeId)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 관리자 글 목록 (§5.1.4) — DRAFT·예약 포함, no-store. */
    @GetMapping("/posts")
    public Mono<ResponseEntity<PageResponse<AdminPostSummary>>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return adminPostService.list(status, type, category, q, sort, page, size)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 관리자 글 단건 (§5.1.5) — status 무관(DRAFT 포함) 편집 로드, no-store. */
    @GetMapping("/posts/{id}")
    public Mono<ResponseEntity<PostDetail>> getById(@PathVariable Long id) {
        return adminPostService.getById(id)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 대시보드 누적 집계 (§7.3, X-21) — 누적 4값, no-store. */
    @GetMapping("/dashboard/stats")
    public Mono<ResponseEntity<DashboardStats>> dashboardStats() {
        return adminPostService.dashboardStats()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /**
     * 프리뷰 토큰 발급 (§5.1.6, X-16) — 200 {token, expiresAt}. 글 존재 확인 후 stateless HMAC 발급.
     */
    @PostMapping("/posts/{id}/preview-token")
    public Mono<ResponseEntity<PreviewTokenResponse>> issuePreviewToken(@PathVariable Long id) {
        // 존재 확인(없으면 404) 후 토큰 발급 — getById 가 POST_NOT_FOUND 를 던진다.
        return adminPostService.getById(id)
                .map(detail -> {
                    PreviewTokenService.IssuedToken issued = previewTokenService.issue(detail.id());
                    return ResponseEntity.ok()
                            .cacheControl(CacheControlHeaders.NO_STORE)
                            .body(new PreviewTokenResponse(issued.token(), issued.expiresAt()));
                });
    }
}
