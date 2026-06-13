package com.wowinfo.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * 인증 관련 설정 바인딩 — {@code app.jwt} / {@code app.otp} / {@code app.auth} (application.yaml §M6).
 * <p>
 * 키·시크릿은 전부 env 주입(기본 빈 값). 빈 값일 때의 dev 폴백(키 자동생성 등)은 각 빈에서 처리하고 경고 로그를 남긴다.
 * 시각 기준은 UTC(저장), TTL 은 ISO-8601 Duration.
 */
@ConfigurationProperties(prefix = "app")
public record AuthProperties(Jwt jwt, Otp otp, Auth auth) {

    /** JWT — RS256 비대칭(security-spec §3.3). 키는 PEM env, 미설정 시 dev 자동생성. */
    public record Jwt(
            String issuer,
            String privateKey,
            String publicKey,
            Duration accessTtl,
            Duration refreshTtl,
            Duration otpPendingTtl) {
    }

    /** OTP — TOTP(RFC 6238). secret 은 AES-GCM at-rest 암호화(X-10), enc-key 는 base64 32바이트. */
    public record Otp(String issuer, String encKey) {
    }

    /** 로그인 보안 — 계정 잠금(영속)·IP rate limit(메모리) (security-spec §5.1, X-9). */
    public record Auth(
            int maxFailedAttempts,
            Duration lockDuration,
            RateLimit rateLimit) {

        public record RateLimit(int loginPerMinute, int otpPerMinute) {
        }
    }
}
