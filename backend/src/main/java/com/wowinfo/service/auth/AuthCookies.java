package com.wowinfo.service.auth;

import com.wowinfo.security.AuthProperties;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * 인증 쿠키 발급/삭제 팩토리 (security-spec §3.3 쿠키 속성 표, api-spec §3).
 * <p>
 * 공통: HttpOnly+Secure+SameSite=Strict. Path 스코핑 — access={@code /api}, refresh={@code /api/admin/auth/refresh},
 * otp_pending={@code /api/admin/auth}. csrf_token 만 non-httpOnly(JS 가 읽어 헤더로 동봉, §8.1).
 * Max-Age 는 토큰 TTL 과 일치시킨다.
 */
@Component
public class AuthCookies {

    public static final String ACCESS = "access_token";
    public static final String REFRESH = "refresh_token";
    public static final String OTP_PENDING = "otp_pending";
    public static final String CSRF = "csrf_token";

    public static final String ACCESS_PATH = "/api";
    public static final String REFRESH_PATH = "/api/admin/auth/refresh";
    public static final String OTP_PENDING_PATH = "/api/admin/auth";
    public static final String CSRF_PATH = "/";

    private final AuthProperties.Jwt jwt;

    public AuthCookies(AuthProperties props) {
        this.jwt = props.jwt();
    }

    public ResponseCookie access(String token) {
        return base(ACCESS, token, ACCESS_PATH, jwt.accessTtl()).build();
    }

    public ResponseCookie refresh(String token) {
        return base(REFRESH, token, REFRESH_PATH, jwt.refreshTtl()).build();
    }

    public ResponseCookie otpPending(String token) {
        return base(OTP_PENDING, token, OTP_PENDING_PATH, jwt.otpPendingTtl()).build();
    }

    /** CSRF double-submit 토큰 — JS 읽기 허용(httpOnly=false), 세션 쿠키. */
    public ResponseCookie csrf(String token) {
        return ResponseCookie.from(CSRF, token)
                .httpOnly(false)
                .secure(true)
                .sameSite("Strict")
                .path(CSRF_PATH)
                .build();
    }

    public ResponseCookie expire(String name, String path) {
        return ResponseCookie.from(name, "")
                .httpOnly(!CSRF.equals(name))
                .secure(true)
                .sameSite("Strict")
                .path(path)
                .maxAge(0)
                .build();
    }

    private ResponseCookie.ResponseCookieBuilder base(String name, String value, String path, Duration ttl) {
        return ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(true)
                .sameSite("Strict")
                .path(path)
                .maxAge(ttl);
    }
}
