package com.wowinfo.service.preview;

import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;

/**
 * 프리뷰 토큰 — stateless HMAC 발급·검증 (api-spec §5.1.6·§4.11, X-16).
 * <p>
 * 토큰 페이로드는 {@code postId.exp}(exp=epoch초), 서명은 {@code HMAC-SHA256(payload, PREVIEW_SECRET)}.
 * 최종 토큰 = base64url({@code postId.exp.sigBase64Url}). DB 저장·개별 폐기 없이 짧은 수명(~30분)으로
 * 폐기를 갈음한다. 발급·검증 모두 백엔드가 수행하며 프론트엔 시크릿이 불필요하다(보안 원칙).
 * <p>
 * 검증 실패(서명 불일치·만료·형식 오류)는 모두 {@link ErrorCode#UNAUTHENTICATED}(401)로 일반화한다.
 */
@Service
public class PreviewTokenService {

    private static final Logger log = LoggerFactory.getLogger(PreviewTokenService.class);

    private static final String HMAC_ALGO = "HmacSHA256";
    /** 토큰 수명 — ~30분(§5.1.6). */
    private static final Duration TTL = Duration.ofMinutes(30);
    /** dev 임시 키 바이트 길이(HMAC-SHA256 블록). */
    private static final int EPHEMERAL_KEY_BYTES = 32;

    private final byte[] secret;

    /**
     * 시크릿 결정 — fail-fast (security-spec, OtpCrypto/JwtKeyProvider 패턴과 정합).
     * <p>
     * 프리뷰 조회 {@code GET /api/posts/preview/{token}} 는 무인증(permitAll)이라, 시크릿이 약하거나
     * 예측 가능하면 누구나 DRAFT 글을 위조 조회할 수 있다. 따라서 하드코딩 상수 키는 금지한다:
     * <ul>
     *   <li>{@code app.preview.secret} 가 설정돼 있으면 그 값을 사용.</li>
     *   <li>미설정 + <b>비운영 프로파일(local·test)</b> → 매 기동 무작위 ephemeral 키 생성 + 경고 로그.
     *       재시작 시 기존 발급 토큰은 무효화되지만, 프리뷰는 단기 수명이라 무해하다. {@code test} 도 포함하는
     *       이유는 통합테스트({@code @SpringBootTest})가 시크릿 없이 컨텍스트를 띄울 수 있어야 하기 때문이다.</li>
     *   <li>미설정 + <b>그 외 프로파일(prod 등)</b> → {@link IllegalStateException} 으로 <b>기동 실패</b>
     *       (운영에서 위조 위험을 방치하지 않는다).</li>
     * </ul>
     */
    public PreviewTokenService(@Value("${app.preview.secret:}") String secret, Environment environment) {
        if (secret != null && !secret.isBlank()) {
            this.secret = secret.getBytes(StandardCharsets.UTF_8);
            return;
        }
        List<String> profiles = List.of(environment.getActiveProfiles());
        boolean nonProd = profiles.contains("local") || profiles.contains("test");
        if (!nonProd) {
            throw new IllegalStateException(
                    "app.preview.secret 미설정 — 프리뷰 조회는 무인증이라 prod 에서 시크릿 없이 기동할 수 없다. "
                            + "env(PREVIEW_SECRET)로 충분히 긴 무작위 시크릿을 주입하라.");
        }
        byte[] ephemeral = new byte[EPHEMERAL_KEY_BYTES];
        new SecureRandom().nextBytes(ephemeral);
        this.secret = ephemeral;
        log.warn("app.preview.secret 미설정(local/test 프로파일) — 기동 시 무작위 임시 키를 생성한다. "
                + "재시작 시 기존 프리뷰 토큰은 무효화된다. 운영에서는 반드시 PREVIEW_SECRET 을 주입하라.");
    }

    /** postId 에 대한 토큰을 발급한다. */
    public IssuedToken issue(Long postId) {
        Instant exp = Instant.now().plus(TTL);
        long epoch = exp.getEpochSecond();
        String payload = postId + "." + epoch;
        String sig = sign(payload);
        String raw = payload + "." + sig;
        String token = base64Url(raw.getBytes(StandardCharsets.UTF_8));
        OffsetDateTime expiresAt = exp.atOffset(ZoneOffset.UTC);
        return new IssuedToken(token, expiresAt);
    }

    /**
     * 토큰을 검증하고 postId 를 반환한다. 서명 불일치·만료·형식 오류는 401 UNAUTHENTICATED.
     */
    public Long verify(String token) {
        if (token == null || token.isBlank()) {
            throw unauthenticated();
        }
        String raw;
        try {
            raw = new String(Base64.getUrlDecoder().decode(token), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            throw unauthenticated();
        }
        // payload = "postId.exp", 그 뒤 "." sig
        int lastDot = raw.lastIndexOf('.');
        if (lastDot <= 0) {
            throw unauthenticated();
        }
        String payload = raw.substring(0, lastDot);
        String sig = raw.substring(lastDot + 1);

        String expected = sign(payload);
        if (!constantTimeEquals(expected, sig)) {
            throw unauthenticated();
        }
        // payload 파싱: postId.exp
        int dot = payload.indexOf('.');
        if (dot <= 0) {
            throw unauthenticated();
        }
        long postId;
        long exp;
        try {
            postId = Long.parseLong(payload.substring(0, dot));
            exp = Long.parseLong(payload.substring(dot + 1));
        } catch (NumberFormatException e) {
            throw unauthenticated();
        }
        if (Instant.now().getEpochSecond() > exp) {
            throw unauthenticated();
        }
        return postId;
    }

    private String sign(String payload) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGO);
            mac.init(new SecretKeySpec(secret, HMAC_ALGO));
            byte[] raw = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return base64Url(raw);
        } catch (Exception e) {
            // HmacSHA256 은 모든 JRE 표준 — 실제 도달하지 않는다.
            throw new IllegalStateException("HMAC 서명 실패", e);
        }
    }

    private static String base64Url(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static ApiException unauthenticated() {
        return new ApiException(ErrorCode.UNAUTHENTICATED);
    }

    /** 발급 결과 — 토큰 문자열 + 만료 시각. */
    public record IssuedToken(String token, OffsetDateTime expiresAt) {
    }
}
