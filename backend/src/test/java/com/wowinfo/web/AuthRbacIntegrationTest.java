package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.service.auth.TokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * 인가(RBAC)·CSRF 통합테스트 (T6.6, security-spec §4.1·§8.1).
 * <p>
 * Access 토큰을 {@link TokenService} 로 직접 발급해(OTP 우회) 권한 매트릭스를 검증한다 — 컨트롤러 존재와
 * 무관하게 {@code authorizeExchange} 가 디스패치 전에 401/403 으로 거른다(권위는 백엔드).
 * <ul>
 *   <li>미인증 /api/admin/** → 401</li>
 *   <li>EDITOR → SUPER_ADMIN 전용(categories 등) 접근 → 403</li>
 *   <li>SUPER_ADMIN → SUPER_ADMIN 전용 접근 허용(컨트롤러 미존재 시 404/405 — 인가는 통과)</li>
 *   <li>CSRF: 상태변경 admin POST 에 토큰 누락 → 403 CSRF_FAILED, 일치 → 통과</li>
 * </ul>
 */
class AuthRbacIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    TokenService tokenService;

    WebTestClient client;

    @BeforeEach
    void setUp() {
        // 각 테스트에 고유 클라이언트 IP — rate limit(IP 단위, 메모리 싱글톤)이 전체 스위트 동시/순차 실행 시
        // 테스트 간 누수되지 않도록(login POST 가 같은 IP 한도를 공유하면 뒤 테스트가 429를 받을 수 있다).
        String ip = "172.16." + (IP_COUNTER.incrementAndGet() % 250 + 1) + ".1";
        client = WebTestClient.bindToApplicationContext(context)
                .configureClient()
                .defaultHeader("X-Forwarded-For", ip)
                .build();
    }

    private static final java.util.concurrent.atomic.AtomicInteger IP_COUNTER =
            new java.util.concurrent.atomic.AtomicInteger();

    private String accessFor(long id, String username, AdminRole role) {
        AdminUser u = AdminUser.builder().id(id).username(username).role(role).build();
        return tokenService.issueAccess(u);
    }

    // ── 미인증 ─────────────────────────────────────────────────────────

    @Test
    void unauthenticated_adminPath_returns401() {
        client.get().uri("/api/admin/me")
                .exchange()
                .expectStatus().isUnauthorized();
    }

    // ── EDITOR 가 SUPER_ADMIN 전용 접근 → 403 ─────────────────────────

    @Test
    void editor_superAdminOnlyPath_returns403() {
        String token = accessFor(2L, "editor", AdminRole.EDITOR);
        client.get().uri("/api/admin/categories")
                .cookie("access_token", token)
                .exchange()
                .expectStatus().isForbidden();
    }

    @Test
    void editor_usersPath_returns403() {
        String token = accessFor(2L, "editor", AdminRole.EDITOR);
        client.get().uri("/api/admin/users")
                .cookie("access_token", token)
                .exchange()
                .expectStatus().isForbidden();
    }

    // ── EDITOR 는 글 경로 접근 인가는 통과(컨트롤러 미존재면 404, 인가 403 아님) ──

    @Test
    void editor_postsPath_authorizationPasses_not403() {
        String token = accessFor(2L, "editor", AdminRole.EDITOR);
        client.get().uri("/api/admin/posts")
                .cookie("access_token", token)
                .exchange()
                .expectStatus().value(s -> org.assertj.core.api.Assertions.assertThat(s).isNotEqualTo(403));
    }

    // ── SUPER_ADMIN 은 전용 경로 인가 통과 ────────────────────────────

    @Test
    void superAdmin_categoriesPath_authorizationPasses_not403() {
        String token = accessFor(1L, "admin", AdminRole.SUPER_ADMIN);
        client.get().uri("/api/admin/categories")
                .cookie("access_token", token)
                .exchange()
                .expectStatus().value(s -> org.assertj.core.api.Assertions.assertThat(s).isNotEqualTo(403));
    }

    // ── 무효 access 토큰 → 401 ─────────────────────────────────────────

    @Test
    void garbageAccessToken_returns401() {
        client.get().uri("/api/admin/me")
                .cookie("access_token", "not.a.jwt")
                .exchange()
                .expectStatus().isUnauthorized();
    }

    // ── CSRF: 상태변경에 토큰 누락 → 403 CSRF_FAILED ──────────────────

    @Test
    void csrf_missingToken_onAdminStateChange_returns403() {
        String token = accessFor(1L, "admin", AdminRole.SUPER_ADMIN);
        client.post().uri("/api/admin/categories")
                .cookie("access_token", token)
                .bodyValue("{}")
                .header("Content-Type", "application/json")
                .exchange()
                .expectStatus().isForbidden()
                .expectBody().jsonPath("$.error.code").isEqualTo("CSRF_FAILED");
    }

    @Test
    void csrf_matchingToken_passesCsrf_not403() {
        String token = accessFor(1L, "admin", AdminRole.SUPER_ADMIN);
        // csrf 쿠키==헤더 일치 시 CSRF 필터를 통과 → 403(인가/CSRF)이 아니어야 한다(컨트롤러 미존재면 404/405 등).
        client.post().uri("/api/admin/categories")
                .cookie("access_token", token)
                .cookie("csrf_token", "tok123")
                .header("X-CSRF-Token", "tok123")
                .bodyValue("{}")
                .header("Content-Type", "application/json")
                .exchange()
                .expectStatus().value(s ->
                        org.assertj.core.api.Assertions.assertThat(s).isNotEqualTo(403));
    }

    // ── 인증 플로우 엔드포인트는 CSRF 면제 ────────────────────────────

    @Test
    void authEndpoints_csrfExempt_loginReachesController() {
        // CSRF 토큰 없이 login POST → CSRF_FAILED 가 아니라 인증 로직(401)까지 도달.
        client.post().uri("/api/admin/auth/login")
                .bodyValue(java.util.Map.of("username", "admin", "password", "wrong"))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("UNAUTHENTICATED");
    }
}
