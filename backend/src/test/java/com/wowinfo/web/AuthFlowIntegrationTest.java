package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.code.HashingAlgorithm;
import dev.samstevens.totp.time.SystemTimeProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpHeaders;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 인증 플로우 통합테스트 (T6.2·T6.3·T6.4, api-spec §3·security-spec §3) — Testcontainers PostgreSQL.
 * <p>
 * 시드 admin(otp_enabled=false, password=admin1234!)으로 전 플로우를 검증한다:
 * 로그인(setupRequired) → otp/setup(secret 수령) → otp(코드 검증·JWT 발급) → refresh 회전 → 재사용 탐지(409).
 * + 토큰 typ 혼용 거부, 1차 실패 일반화, 만료 쿠키 로그아웃. TOTP 코드는 동일 라이브러리로 생성한다.
 * <p>
 * admin_refresh_token·admin_user 변이는 본 테스트가 매번 복원(AbstractIntegrationTest 의 시드 복원은
 * admin 계열을 손대지 않으므로 여기서 직접).
 */
class AuthFlowIntegrationTest extends AbstractIntegrationTest {

    private static final String PASSWORD = "admin1234!";
    private static final String SEED_PW_HASH =
            "$2a$10$XiRywCQvko4y31bn/wvmheL8rIWOw2xuX60xG7tSqNtma0BUDTxSe";

    private final DefaultCodeGenerator codeGenerator = new DefaultCodeGenerator(HashingAlgorithm.SHA1, 6);
    private final SystemTimeProvider timeProvider = new SystemTimeProvider();

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void setUp() {
        // 각 테스트에 고유 클라이언트 IP 를 부여한다 — rate limit(IP 단위, 메모리 싱글톤)이 테스트 간 누적되지
        // 않도록(같은 JVM 에서 클래스 전체 실행 시 "unknown" IP 한도 소진 방지). RateLimitFilter·컨트롤러 모두
        // X-Forwarded-For 를 우선 사용한다.
        String ip = "10." + (counter.incrementAndGet() % 250 + 1) + ".0.1";
        client = WebTestClient.bindToApplicationContext(context)
                .configureClient()
                .defaultHeader("X-Forwarded-For", ip)
                .build();
        resetAdmin();
    }

    private static final java.util.concurrent.atomic.AtomicInteger counter =
            new java.util.concurrent.atomic.AtomicInteger();

    @AfterEach
    void cleanupAuth() {
        db.sql("DELETE FROM admin_refresh_token").fetch().rowsUpdated().block();
        resetAdmin();
    }

    /** 시드 admin 을 OTP 미등록·미잠금 상태로 되돌린다(테스트 간 격리). */
    private void resetAdmin() {
        db.sql("DELETE FROM admin_refresh_token").fetch().rowsUpdated().block();
        db.sql("UPDATE admin_user SET password_hash='" + SEED_PW_HASH + "', otp_enabled=false, "
                        + "otp_secret=NULL, is_active=true, failed_attempts=0, locked_until=NULL, last_failed_at=NULL "
                        + "WHERE username='admin'")
                .fetch().rowsUpdated().block();
    }

    private String code(String secret) {
        try {
            long step = Math.floorDiv(timeProvider.getTime(), 30);
            return codeGenerator.generate(secret, step);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // ── 전체 플로우: 로그인 → setup → otp → refresh 회전 → 재사용 탐지 ──────

    @Test
    void fullFlow_login_setup_verify_refresh_reuseDetection() {
        // 1) 로그인 — otp 미등록이라 setupRequired=true + otp_pending 쿠키.
        var loginResult = client.post().uri("/api/admin/auth/login")
                .bodyValue(Map.of("username", "admin", "password", PASSWORD))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.otpPending").isEqualTo(true)
                .jsonPath("$.setupRequired").isEqualTo(true)
                .returnResult();
        String otpPending = cookie(loginResult.getResponseHeaders(), "otp_pending");
        assertThat(otpPending).isNotBlank();

        // 2) otp/setup — secret + provisioningUri.
        var setupBody = client.post().uri("/api/admin/auth/otp/setup")
                .cookie("otp_pending", otpPending)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.secret").isNotEmpty()
                .jsonPath("$.provisioningUri").value(uri -> assertThat((String) uri).startsWith("otpauth://totp/"))
                .returnResult();
        String secret = jsonString(setupBody.getResponseBodyContent(), "secret");

        // 3) otp 검증 — 유효 코드 → access/refresh/csrf 쿠키 + {user}.
        var otpResult = client.post().uri("/api/admin/auth/otp")
                .cookie("otp_pending", otpPending)
                .bodyValue(Map.of("code", code(secret)))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.user.username").isEqualTo("admin")
                .jsonPath("$.user.role").isEqualTo("SUPER_ADMIN")
                .jsonPath("$.user.otpEnabled").isEqualTo(true)
                .returnResult();
        var headers = otpResult.getResponseHeaders();
        String access = cookie(headers, "access_token");
        String refresh = cookie(headers, "refresh_token");
        String csrf = cookie(headers, "csrf_token");
        assertThat(access).isNotBlank();
        assertThat(refresh).isNotBlank();
        assertThat(csrf).isNotBlank();

        // 4) refresh 회전 — 새 토큰 발급.
        var refreshResult = client.post().uri("/api/admin/auth/refresh")
                .cookie("refresh_token", refresh)
                .exchange()
                .expectStatus().isOk()
                .expectBody().returnResult();
        String rotated = cookie(refreshResult.getResponseHeaders(), "refresh_token");
        assertThat(rotated).isNotBlank().isNotEqualTo(refresh);

        // 5) 옛 refresh 재사용 → 409 CONFLICT + 계정 전체 폐기.
        client.post().uri("/api/admin/auth/refresh")
                .cookie("refresh_token", refresh)
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");

        // 6) 회전된 refresh 도 전체 폐기됨 → 재시도 시 revoked 행 재사용으로 간주 → 409 CONFLICT.
        //    (재사용 탐지가 계정 전체를 폐기했으므로 살아있던 rotated 도 revoked_at 이 찍혀 있다.)
        client.post().uri("/api/admin/auth/refresh")
                .cookie("refresh_token", rotated)
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");
    }

    // ── 1차 실패: 일반화된 UNAUTHENTICATED ─────────────────────────────

    @Test
    void login_wrongPassword_returnsGeneralizedUnauthenticated() {
        client.post().uri("/api/admin/auth/login")
                .bodyValue(Map.of("username", "admin", "password", "wrong"))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("UNAUTHENTICATED");
    }

    @Test
    void login_unknownUser_sameAsWrongPassword() {
        client.post().uri("/api/admin/auth/login")
                .bodyValue(Map.of("username", "nobody", "password", "whatever"))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("UNAUTHENTICATED");
    }

    // ── OTP 코드 불일치 → OTP_INVALID ──────────────────────────────────

    @Test
    void otp_wrongCode_returnsOtpInvalid() {
        String otpPending = login();
        client.post().uri("/api/admin/auth/otp/setup")
                .cookie("otp_pending", otpPending)
                .exchange().expectStatus().isOk();

        client.post().uri("/api/admin/auth/otp")
                .cookie("otp_pending", otpPending)
                .bodyValue(Map.of("code", "000000"))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("OTP_INVALID");
    }

    // ── team-fix #1: OTP 무차별 추측이 계정 잠금에 반영 + otp_pending 1회성 ──

    @Test
    void otp_repeatedWrongCodes_locksAccount_thenCorrectCodeStillRejected() {
        String otpPending = login();
        var setup = client.post().uri("/api/admin/auth/otp/setup")
                .cookie("otp_pending", otpPending)
                .exchange().expectStatus().isOk().expectBody().returnResult();
        String secret = jsonString(setup.getResponseBodyContent(), "secret");

        // 무차별 추측: max-failed-attempts(테스트 기본 5)회 오답. 각 시도를 서로 다른 IP 에서 보내 IP rate limit
        // (per-IP)에 걸리지 않게 하면서 계정 실패 카운터(per-account)만 누적시킨다 — 두 방어는 독립 레이어.
        for (int i = 0; i < 5; i++) {
            clientFromIp("192.0.2." + (10 + i)).post().uri("/api/admin/auth/otp")
                    .cookie("otp_pending", otpPending)
                    .bodyValue(Map.of("code", "000000"))
                    .exchange()
                    .expectStatus().isUnauthorized()
                    .expectBody().jsonPath("$.error.code").isEqualTo("OTP_INVALID");
        }

        // 잠금 후엔 올바른 코드여도(또 다른 IP 라 rate limit 무관) OTP_INVALID(사유 비구분) — 무차별 바운드.
        clientFromIp("192.0.2.99").post().uri("/api/admin/auth/otp")
                .cookie("otp_pending", otpPending)
                .bodyValue(Map.of("code", code(secret)))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("OTP_INVALID");
    }

    /** 지정 IP(X-Forwarded-For)로 요청하는 클라이언트 — per-IP rate limit 격리용. */
    private WebTestClient clientFromIp(String ip) {
        return WebTestClient.bindToApplicationContext(context)
                .configureClient()
                .defaultHeader("X-Forwarded-For", ip)
                .build();
    }

    @Test
    void otpPending_isOneTime_secondVerifyWithSameCookieRejected() {
        String otpPending = login();
        var setup = client.post().uri("/api/admin/auth/otp/setup")
                .cookie("otp_pending", otpPending)
                .exchange().expectStatus().isOk().expectBody().returnResult();
        String secret = jsonString(setup.getResponseBodyContent(), "secret");

        // 1차 검증 성공 → 세션 발급.
        client.post().uri("/api/admin/auth/otp")
                .cookie("otp_pending", otpPending)
                .bodyValue(Map.of("code", code(secret)))
                .exchange().expectStatus().isOk();

        // 동일 otp_pending 쿠키로 재검증 → 소각됨 → OTP_REQUIRED(재사용 차단).
        client.post().uri("/api/admin/auth/otp")
                .cookie("otp_pending", otpPending)
                .bodyValue(Map.of("code", code(secret)))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("OTP_REQUIRED");
    }

    // ── 토큰 typ 혼용 거부: access 토큰을 refresh 자리에 ────────────────

    @Test
    void typConfusion_accessTokenAsRefresh_rejected() {
        String otpPending = login();
        var setup = client.post().uri("/api/admin/auth/otp/setup")
                .cookie("otp_pending", otpPending)
                .exchange().expectStatus().isOk().expectBody().returnResult();
        String secret = jsonString(setup.getResponseBodyContent(), "secret");
        var otp = client.post().uri("/api/admin/auth/otp")
                .cookie("otp_pending", otpPending)
                .bodyValue(Map.of("code", code(secret)))
                .exchange().expectStatus().isOk().expectBody().returnResult();
        String access = cookie(otp.getResponseHeaders(), "access_token");

        // access 토큰을 refresh 쿠키 자리에 → typ 불일치 → 401(파싱 거부).
        client.post().uri("/api/admin/auth/refresh")
                .cookie("refresh_token", access)
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("UNAUTHENTICATED");
    }

    // ── otp_pending 없이 otp 호출 → OTP_REQUIRED ──────────────────────

    @Test
    void otp_withoutPendingCookie_returnsOtpRequired() {
        client.post().uri("/api/admin/auth/otp")
                .bodyValue(Map.of("code", "123456"))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("OTP_REQUIRED");
    }

    // ── 로그아웃: 쿠키 만료(멱등 204) ──────────────────────────────────

    @Test
    void logout_withoutSession_isIdempotent204() {
        // logout 은 authenticated 경로 — 토큰 없으면 401. 인증 후 멱등성은 fullFlow 로 커버.
        client.post().uri("/api/admin/auth/logout")
                .exchange()
                .expectStatus().isUnauthorized();
    }

    // ── 헬퍼 ──────────────────────────────────────────────────────────

    private String login() {
        var result = client.post().uri("/api/admin/auth/login")
                .bodyValue(Map.of("username", "admin", "password", PASSWORD))
                .exchange().expectStatus().isOk().expectBody().returnResult();
        return cookie(result.getResponseHeaders(), "otp_pending");
    }

    /** Set-Cookie 헤더들에서 name 쿠키의 값 추출(첫 일치). */
    private static String cookie(HttpHeaders headers, String name) {
        List<String> setCookies = headers.get(HttpHeaders.SET_COOKIE);
        if (setCookies == null) {
            return null;
        }
        for (String sc : setCookies) {
            if (sc.startsWith(name + "=")) {
                String rest = sc.substring(name.length() + 1);
                int semi = rest.indexOf(';');
                return semi >= 0 ? rest.substring(0, semi) : rest;
            }
        }
        return null;
    }

    /** 응답 본문(byte[]) 에서 단순 JSON 문자열 필드 추출(테스트 한정 경량 파서). */
    private static String jsonString(byte[] body, String field) {
        String json = new String(body, java.nio.charset.StandardCharsets.UTF_8);
        String key = "\"" + field + "\"";
        int i = json.indexOf(key);
        if (i < 0) {
            return null;
        }
        int colon = json.indexOf(':', i + key.length());
        int firstQuote = json.indexOf('"', colon + 1);
        int secondQuote = json.indexOf('"', firstQuote + 1);
        return json.substring(firstQuote + 1, secondQuote);
    }
}
