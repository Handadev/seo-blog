package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.security.AuthPrincipal;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.util.List;
import java.util.Map;

import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockAuthentication;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.springSecurity;

/**
 * 관리자 계정 API 통합테스트 (T7.3, api-spec §5.3) — Testcontainers PostgreSQL.
 * <p>
 * 인증은 {@code spring-security-test} 의 {@code mockAuthentication} 으로 SUPER_ADMIN
 * {@link AuthPrincipal}(시드 운영자 id=1) + {@code ROLE_SUPER_ADMIN} 을 직접 주입한다(AdminPostIntegrationTest
 * 패턴). 상태변경은 CSRF double-submit(쿠키==헤더 동일 값) 동반.
 * <p>
 * <b>격리 주의</b>: 공유 컨테이너의 {@code AbstractIntegrationTest#restoreSeedState()} 는 {@code admin_user} 를
 * 정리하지 않으므로, 본 테스트가 생성한 비-시드 계정은 {@link #cleanupUsers()} 에서 직접 삭제해 시드 상태
 * (admin_user 1행, username='admin', id=1)로 복원한다.
 */
class AdminUserIntegrationTest extends AbstractIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;
    long carId;

    @BeforeEach
    void setup() {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity())
                .configureClient()
                .build();
        carId = db.sql("SELECT id FROM category WHERE slug = 'car'")
                .map(row -> row.get("id", Long.class)).one().block();
    }

    /**
     * 시드 외 계정(id != 1) 제거 — admin_user 는 공유 AfterEach 가 손대지 않으므로 직접 복원.
     * <p>
     * JUnit 은 서브클래스 @AfterEach 를 부모({@code restoreSeedState}, post 삭제)보다 <b>먼저</b> 실행하므로,
     * 비-시드 작성자가 남긴 post 를 여기서 먼저 지워 author_id FK RESTRICT 위반을 피한다.
     */
    @AfterEach
    void cleanupUsers() {
        db.sql("DELETE FROM post_tag WHERE post_id IN (SELECT id FROM post WHERE author_id <> 1)")
                .fetch().rowsUpdated().block();
        db.sql("DELETE FROM review_detail WHERE post_id IN (SELECT id FROM post WHERE author_id <> 1)")
                .fetch().rowsUpdated().block();
        db.sql("DELETE FROM post WHERE author_id <> 1").fetch().rowsUpdated().block();
        db.sql("DELETE FROM admin_user WHERE id <> 1").fetch().rowsUpdated().block();
    }

    /** SUPER_ADMIN 인증(AuthPrincipal id=1) 컨텍스트. CSRF 토큰은 호출부에서 동반. */
    private WebTestClient superAdmin() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.SUPER_ADMIN);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")));
        return client.mutateWith(mockAuthentication(auth));
    }

    // ─────────────────────────── 생성·민감필드 미노출 ───────────────────────────

    @Test
    void create_returnsPublicProjection_withoutSensitiveFields() {
        superAdmin().post().uri("/api/admin/users")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "username", "editor1", "password", "secret12",
                        "role", "EDITOR", "displayName", "김기자"))
                .exchange()
                .expectStatus().isCreated()
                .expectHeader().valueMatches("Location", "/api/admin/users/\\d+")
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.username").isEqualTo("editor1")
                .jsonPath("$.role").isEqualTo("EDITOR")
                .jsonPath("$.displayName").isEqualTo("김기자")
                .jsonPath("$.isActive").isEqualTo(true)
                .jsonPath("$.otpEnabled").isEqualTo(false)
                // 민감 필드는 응답에 절대 노출 금지(X-10).
                .jsonPath("$.passwordHash").doesNotExist()
                .jsonPath("$.password_hash").doesNotExist()
                .jsonPath("$.otpSecret").doesNotExist()
                .jsonPath("$.otp_secret").doesNotExist()
                .jsonPath("$.password").doesNotExist();

        // 실제로 BCrypt 해시가 저장됐는지(평문 아님) 확인.
        String hash = db.sql("SELECT password_hash FROM admin_user WHERE username = 'editor1'")
                .map(row -> row.get("password_hash", String.class)).one().block();
        org.junit.jupiter.api.Assertions.assertNotNull(hash);
        org.junit.jupiter.api.Assertions.assertTrue(hash.startsWith("$2"));
        org.junit.jupiter.api.Assertions.assertNotEquals("secret12", hash);
    }

    @Test
    void create_duplicateUsername_returns409() {
        // 시드 'admin' 과 중복.
        superAdmin().post().uri("/api/admin/users")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "username", "admin", "password", "secret12",
                        "role", "EDITOR", "displayName", "중복"))
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");
    }

    @Test
    void create_shortPassword_returns422() {
        superAdmin().post().uri("/api/admin/users")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "username", "weakpw", "password", "short",
                        "role", "EDITOR", "displayName", "약한비번"))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void create_invalidRole_returns422() {
        superAdmin().post().uri("/api/admin/users")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "username", "badrole", "password", "secret12",
                        "role", "ROOT", "displayName", "잘못된역할"))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    // ─────────────────────────── 수정: isActive 토글(X-1) ───────────────────────────

    @Test
    void update_togglesIsActive_andUpdatesFields() {
        long id = createUser("toggle1", "secret12", "EDITOR", "토글");

        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("role", "EDITOR", "displayName", "수정됨", "isActive", false))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.displayName").isEqualTo("수정됨")
                .jsonPath("$.isActive").isEqualTo(false)
                .jsonPath("$.passwordHash").doesNotExist()
                .jsonPath("$.otpSecret").doesNotExist();

        Boolean active = db.sql("SELECT is_active FROM admin_user WHERE id = :id")
                .bind("id", id).map(row -> row.get("is_active", Boolean.class)).one().block();
        org.junit.jupiter.api.Assertions.assertEquals(Boolean.FALSE, active);
    }

    @Test
    void update_password_rehashes() {
        long id = createUser("pwchange", "secret12", "EDITOR", "비번변경");
        String before = passwordHashOf(id);

        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("password", "newsecret123"))
                .exchange()
                .expectStatus().isOk();

        String after = passwordHashOf(id);
        org.junit.jupiter.api.Assertions.assertNotEquals(before, after);
        org.junit.jupiter.api.Assertions.assertTrue(after.startsWith("$2"));
    }

    @Test
    void update_notFound_returns404() {
        superAdmin().put().uri("/api/admin/users/{id}", 999999L)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("displayName", "없음"))
                .exchange()
                .expectStatus().isNotFound()
                .expectBody().jsonPath("$.error.code").isEqualTo("RESOURCE_NOT_FOUND");
    }

    // ─────────────────────────── 삭제: 글 유무 가드 ───────────────────────────

    @Test
    void delete_userWithoutPosts_succeeds204() {
        long id = createUser("nopost", "secret12", "EDITOR", "글없음");

        superAdmin().delete().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isNoContent();

        Long count = db.sql("SELECT count(*) FROM admin_user WHERE id = :id")
                .bind("id", id).map(row -> row.get(0, Long.class)).one().block();
        org.junit.jupiter.api.Assertions.assertEquals(0L, count);
    }

    @Test
    void delete_userWithPosts_returns409() {
        long id = createUser("haspost", "secret12", "EDITOR", "글있음");
        insertPostBy(id, "글있음-슬러그");

        superAdmin().delete().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");

        // 여전히 존재(하드삭제 차단).
        Long count = db.sql("SELECT count(*) FROM admin_user WHERE id = :id")
                .bind("id", id).map(row -> row.get(0, Long.class)).one().block();
        org.junit.jupiter.api.Assertions.assertEquals(1L, count);
    }

    // ─────────────────────────── OTP 재설정(X-20) ───────────────────────────

    @Test
    void otpReset_disablesAndClearsSecret() {
        long id = createUser("otpuser", "secret12", "EDITOR", "오티피");
        // OTP 등록된 상태로 세팅.
        db.sql("UPDATE admin_user SET otp_enabled = true, otp_secret = 'BASE32SECRET' WHERE id = :id")
                .bind("id", id).fetch().rowsUpdated().block();

        superAdmin().post().uri("/api/admin/users/{id}/otp-reset", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.id").isEqualTo(id)
                .jsonPath("$.otpEnabled").isEqualTo(false);

        // secret 폐기·enabled=false → 다음 로그인 시 setup 분기 강제.
        Map<String, Object> row = db.sql(
                        "SELECT otp_enabled, otp_secret FROM admin_user WHERE id = :id")
                .bind("id", id)
                .map((r, meta) -> Map.<String, Object>of(
                        "enabled", r.get("otp_enabled", Boolean.class),
                        "hasSecret", r.get("otp_secret", String.class) != null))
                .one().block();
        org.junit.jupiter.api.Assertions.assertEquals(Boolean.FALSE, row.get("enabled"));
        org.junit.jupiter.api.Assertions.assertEquals(Boolean.FALSE, row.get("hasSecret"));
    }

    // ─────────────────────────── 목록 ───────────────────────────

    @Test
    void list_includesSeedAndCreated_noSensitiveFields() {
        createUser("listed", "secret12", "EDITOR", "목록표시");

        superAdmin().get().uri("/api/admin/users")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.content[?(@.username == 'admin')]").exists()
                .jsonPath("$.content[?(@.username == 'listed')]").exists()
                .jsonPath("$.content[0].passwordHash").doesNotExist()
                .jsonPath("$.content[0].otpSecret").doesNotExist();
    }

    // ─────────────── 마지막 SUPER_ADMIN 락아웃 가드(코드리뷰 HIGH) ───────────────
    // 시드 admin(id=1)이 유일한 활성 SUPER_ADMIN. 거부 케이스는 id=1 을 변경하지 않으므로(거부됨)
    // 시드 상태가 보존된다. 성공 케이스는 별도 SUPER_ADMIN 을 새로 만들어 그 계정에만 적용한다.

    @Test
    void update_demoteLastSuperAdmin_returns409() {
        // 유일한 활성 SUPER_ADMIN(id=1)을 EDITOR 로 강등 시도 → 거부.
        superAdmin().put().uri("/api/admin/users/{id}", 1L)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("role", "EDITOR"))
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");

        // 시드 admin 은 여전히 SUPER_ADMIN·활성.
        assertSeedAdminIntact();
    }

    @Test
    void update_deactivateLastSuperAdmin_returns409() {
        superAdmin().put().uri("/api/admin/users/{id}", 1L)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("isActive", false))
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");

        assertSeedAdminIntact();
    }

    @Test
    void delete_lastSuperAdmin_returns409() {
        superAdmin().delete().uri("/api/admin/users/{id}", 1L)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");

        assertSeedAdminIntact();
    }

    @Test
    void update_demoteSuperAdmin_whenAnotherExists_succeeds() {
        // 두 번째 SUPER_ADMIN 을 만들면 첫 계정(또는 이 계정) 강등이 허용된다.
        long second = createUser("super2", "secret12", "SUPER_ADMIN", "두번째관리자");

        superAdmin().put().uri("/api/admin/users/{id}", second)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("role", "EDITOR"))
                .exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.role").isEqualTo("EDITOR");
    }

    @Test
    void delete_superAdmin_whenAnotherExists_succeeds() {
        long second = createUser("super3", "secret12", "SUPER_ADMIN", "세번째관리자");

        superAdmin().delete().uri("/api/admin/users/{id}", second)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isNoContent();
    }

    /** 시드 admin(id=1)이 SUPER_ADMIN·활성으로 유지됨을 확인. */
    private void assertSeedAdminIntact() {
        Map<String, Object> row = db.sql(
                        "SELECT role, is_active FROM admin_user WHERE id = 1")
                .map((r, meta) -> Map.<String, Object>of(
                        "role", r.get("role", String.class),
                        "active", r.get("is_active", Boolean.class)))
                .one().block();
        org.junit.jupiter.api.Assertions.assertEquals("SUPER_ADMIN", row.get("role"));
        org.junit.jupiter.api.Assertions.assertEquals(Boolean.TRUE, row.get("active"));
    }

    // ─────────────────────────── penNames (M25) ───────────────────────────

    @Test
    void create_returnsPenNamesAsEmptyList() {
        // 계정 생성 직후 penNames 는 빈 배열로 노출돼야 한다.
        superAdmin().post().uri("/api/admin/users")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "username", "pnuser1", "password", "secret12",
                        "role", "EDITOR", "displayName", "필명테스트"))
                .exchange()
                .expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.penNames").isArray()
                .jsonPath("$.penNames.length()").isEqualTo(0);
    }

    @Test
    void update_penNames_storedAndExposed() {
        long id = createUser("pnuser2", "secret12", "EDITOR", "필명저장");

        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", List.of("홍길동", "도우너")))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.penNames.length()").isEqualTo(2)
                .jsonPath("$.penNames[0]").isEqualTo("홍길동")
                .jsonPath("$.penNames[1]").isEqualTo("도우너");

        // GET /users 목록에서도 penNames 노출.
        superAdmin().get().uri("/api/admin/users")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content[?(@.username == 'pnuser2')].penNames[0]")
                .isEqualTo("홍길동");
    }

    @Test
    void update_penNames_null_keepsExisting() {
        long id = createUser("pnuser3", "secret12", "EDITOR", "필명유지");
        // 먼저 필명 등록.
        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", List.of("기존필명")))
                .exchange().expectStatus().isOk();

        // penNames 미포함(null) 으로 다른 필드만 수정 — 기존 필명 유지.
        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("displayName", "이름변경"))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.displayName").isEqualTo("이름변경")
                .jsonPath("$.penNames[0]").isEqualTo("기존필명");
    }

    @Test
    void update_penNames_removeDuplicatesAndEmpty() {
        long id = createUser("pnuser4", "secret12", "EDITOR", "중복빈값");

        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", List.of("동일", "  ", "동일", "다름")))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.penNames.length()").isEqualTo(2)
                .jsonPath("$.penNames[0]").isEqualTo("동일")
                .jsonPath("$.penNames[1]").isEqualTo("다름");
    }

    @Test
    void update_penNames_tooLong_returns422() {
        long id = createUser("pnuser5", "secret12", "EDITOR", "길이초과");
        String tooLong = "a".repeat(61);

        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", List.of(tooLong)))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void update_penNames_tooManyCap_returns422() {
        long id = createUser("pnuser6", "secret12", "EDITOR", "개수초과");
        List<String> tooMany = new java.util.ArrayList<>();
        for (int i = 1; i <= 21; i++) {
            tooMany.add("필명" + i);
        }

        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", tooMany))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void list_exposesPenNames() {
        long id = createUser("pnuser7", "secret12", "EDITOR", "목록노출");
        superAdmin().put().uri("/api/admin/users/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", List.of("기자A")))
                .exchange().expectStatus().isOk();

        superAdmin().get().uri("/api/admin/users")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content[?(@.username == 'pnuser7')].penNames[0]")
                .isEqualTo("기자A");
    }

    @Test
    void me_exposesPenNames() {
        // 시드 계정(id=1)에 penNames 등록 후 GET /me 에서 노출 확인(AC "GET /me 응답 penNames 노출").
        superAdmin().put().uri("/api/admin/users/{id}", 1L)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", List.of("메인기자", "편집장")))
                .exchange().expectStatus().isOk();

        // GET /me — superAdmin() 헬퍼는 AuthPrincipal(id=1) 을 주입하므로 시드 계정 본인 조회.
        superAdmin().get().uri("/api/admin/me")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.penNames").isArray()
                .jsonPath("$.penNames.length()").isEqualTo(2)
                .jsonPath("$.penNames[0]").isEqualTo("메인기자")
                .jsonPath("$.penNames[1]").isEqualTo("편집장");

        // 테스트 격리: 시드 계정 penNames 원복(다른 테스트에 부작용 없도록).
        superAdmin().put().uri("/api/admin/users/{id}", 1L)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("penNames", List.of()))
                .exchange().expectStatus().isOk();
    }

    // ─────────────────────────── 헬퍼 ───────────────────────────

    private long createUser(String username, String password, String role, String displayName) {
        return superAdmin().post().uri("/api/admin/users")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "username", username, "password", password,
                        "role", role, "displayName", displayName))
                .exchange()
                .expectStatus().isCreated()
                .returnResult(Map.class)
                .getResponseBody()
                .blockFirst()
                .get("id") instanceof Number n ? n.longValue() : -1L;
    }

    private String passwordHashOf(long id) {
        return db.sql("SELECT password_hash FROM admin_user WHERE id = :id")
                .bind("id", id).map(row -> row.get("password_hash", String.class)).one().block();
    }

    private void insertPostBy(long authorId, String slug) {
        db.sql("""
                        INSERT INTO post (slug, type, category_id, status, layout, title, body,
                                          author_id, view_count, read_minutes, published_at, robots_index,
                                          created_at, updated_at)
                        VALUES (:slug, 'ARTICLE', :cat, 'DRAFT', 'STANDARD', :title, '<p>본문</p>',
                                :author, 0, 1, NULL, true, now(), now())
                        """)
                .bind("slug", slug).bind("cat", carId).bind("title", slug)
                .bind("author", authorId)
                .fetch().rowsUpdated().block();
    }
}
