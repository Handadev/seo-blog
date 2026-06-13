package com.wowinfo.web;

import com.wowinfo.service.admin.AdminPostService;
import com.wowinfo.service.preview.PreviewTokenService;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * DRAFT 프리뷰 조회 (api-spec §4.11, X-16) — 무인증, 유효한 프리뷰 토큰 자체가 자격.
 * <p>
 * 토큰을 HMAC 검증({@link PreviewTokenService})해 postId 를 얻고, status 무관으로 글을 조립하되
 * {@code robotsIndex} 는 false 강제(DRAFT noindex 규칙). 서명 불일치·만료 → 401, 글 삭제됨 → 404.
 * 응답은 항상 no-store. 발급은 §5.1.6({@link AdminPostController}).
 */
@RestController
public class PostPreviewController {

    private final PreviewTokenService previewTokenService;
    private final AdminPostService adminPostService;

    public PostPreviewController(PreviewTokenService previewTokenService,
                                AdminPostService adminPostService) {
        this.previewTokenService = previewTokenService;
        this.adminPostService = adminPostService;
    }

    @GetMapping("/api/posts/preview/{token}")
    public Mono<ResponseEntity<PostDetail>> preview(@PathVariable String token) {
        // 검증 실패는 ApiException(UNAUTHENTICATED) → 401. defer 로 reactive 체인에서 평가.
        return Mono.fromCallable(() -> previewTokenService.verify(token))
                .flatMap(adminPostService::previewDetail)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }
}
