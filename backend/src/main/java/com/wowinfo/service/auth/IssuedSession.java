package com.wowinfo.service.auth;

import com.wowinfo.domain.AdminUser;

/**
 * OTP 검증/refresh 회전 성공 시 발급되는 세션 묶음 — 컨트롤러가 쿠키로 굽는다.
 * {@code csrfToken} 은 double-submit 용(§8.1), {@code refreshRaw} 는 원문(서버는 해시만 저장).
 */
public record IssuedSession(AdminUser user, String accessToken, String refreshRaw, String csrfToken) {
}
