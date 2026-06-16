package com.wowinfo.web;

import com.wowinfo.service.admin.MediaService;
import com.wowinfo.web.dto.media.MediaBookmarkRequest;
import com.wowinfo.web.dto.media.MediaBookmarkResponse;
import com.wowinfo.web.dto.media.MediaPage;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 관리자 미디어 라이브러리 API (M13) — EDITOR 이상(SecurityConfig 권위 강제), 응답은 no-store.
 * <p>
 * {@code GET /api/admin/media?page&size&q&bookmarked} 페이징 목록(created_at DESC, q 는 filename/alt ILIKE,
 * bookmarked=true 면 북마크만, M17) + {@code DELETE /api/admin/media/{id}} 삭제(참조 중 409·미참조 204) +
 * {@code PATCH /api/admin/media/{id}/bookmark} 북마크 토글(M17-D1, 미존재 404). 검증·dedup·ref-count 는
 * {@link MediaService}. "사용 중" 판정(ref-count)은 목록에 포함하지 않는다 — 프론트가 본문 url 매칭으로 판정한다(D5).
 */
@RestController
@RequestMapping("/api/admin/media")
public class AdminMediaController {

    private final MediaService mediaService;

    public AdminMediaController(MediaService mediaService) {
        this.mediaService = mediaService;
    }

    /** 미디어 목록/검색 — 200, no-store. bookmarked=true 면 북마크만(M17). */
    @GetMapping
    public Mono<ResponseEntity<MediaPage>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean bookmarked) {
        return mediaService.list(q, page, size, bookmarked)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /**
     * 북마크 토글(M17-D1) — body {@code {"bookmarked":bool}} → 200 {@code {"id","bookmarked"}}, 미존재 404.
     * {@code bookmarked} 필드 누락/null 은 422(VALIDATION_FAILED) — 빈 바디 무음 해제 방지. no-store.
     */
    @PatchMapping("/{id}/bookmark")
    public Mono<ResponseEntity<MediaBookmarkResponse>> bookmark(
            @PathVariable Long id,
            @RequestBody MediaBookmarkRequest request) {
        if (request.bookmarked() == null) {
            return Mono.error(ApiException.validation("bookmarked 필드는 필수입니다.",
                    java.util.Map.of("bookmarked", "must not be null")));
        }
        return mediaService.setBookmark(id, request.bookmarked())
                .map(media -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(new MediaBookmarkResponse(media.getId(), media.isBookmarked())));
    }

    /** 미디어 삭제 — 미참조 204, 참조 중 409, 미존재 404. */
    @DeleteMapping("/{id}")
    public Mono<ResponseEntity<Void>> delete(@PathVariable Long id) {
        return mediaService.delete(id)
                .thenReturn(ResponseEntity.noContent()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .<Void>build());
    }
}
