package com.wowinfo.web.dto.admin.post;

import java.time.OffsetDateTime;

/**
 * 프리뷰 토큰 발급 응답 (api-spec §5.1.6, X-16).
 * <p>
 * {@code token} = stateless HMAC 서명 토큰(base64url), {@code expiresAt} = 만료 시각(~30분).
 * 클라이언트가 {@code {SITE_URL}/preview/{token}} 을 조립한다.
 */
public record PreviewTokenResponse(String token, OffsetDateTime expiresAt) {
}
