package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.security.AuthPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockAuthentication;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.springSecurity;

/**
 * 푸터 하이브리드 CMS(M20.3) 통합테스트 — 페이지 CRUD·살균·slug 중복, 푸터 그룹/링크 CRUD·reorder·공개 구조,
 * 권한 매트릭스.
 * <p>
 * AC: page body 살균(저장 XSS 차단)·slug 중복 409 · footer 그룹/링크 reorder 원자성 · 공개
 * {@code GET /api/footer} → {@code [{title, links:[{label, href}]}]} · 내부 href {@code /p/{slug}} ·
 * page_slug/external_href 정확히 하나 422 · 무인증 차단(401).
 */
class FooterPagesIntegrationTest extends AbstractIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void setup() {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity()).configureClient().build();
    }

    /** 토큰 치환 테스트가 넣은 branding/business_info 키를 정리(site_setting 은 부모 정리에서 제외됨). */
    @org.junit.jupiter.api.AfterEach
    void cleanupSettings() {
        db.sql("DELETE FROM site_setting WHERE key IN ('branding','business_info')")
                .fetch().rowsUpdated().block();
    }

    private WebTestClient editor() {
        AuthPrincipal principal = new AuthPrincipal(2L, "에디터", AdminRole.EDITOR);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_EDITOR")));
        return client.mutateWith(mockAuthentication(auth));
    }

    // ─────────────────────────────── 페이지 ───────────────────────────────

    /** 페이지 생성 — body 살균(script 제거), 공개 GET /api/pages/{slug} 반영. */
    @Test
    void page_create_sanitizesBody_andPublicExposes() {
        editor().post().uri("/api/admin/pages")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "slug", "about", "title", "소개",
                        "body", "<p>안녕</p><script>alert(1)</script><img src=x onerror=alert(1)>"))
                .exchange()
                .expectStatus().isCreated()
                .expectHeader().valueMatches("Location", "/api/admin/pages/\\d+")
                .expectBody()
                .jsonPath("$.slug").isEqualTo("about")
                .jsonPath("$.published").isEqualTo(true);

        // 공개 응답 — {slug,title,body}, script 제거됨.
        client.get().uri("/api/pages/{slug}", "about")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.slug").isEqualTo("about")
                .jsonPath("$.title").isEqualTo("소개")
                .jsonPath("$.body").value(b -> {
                    assertThat((String) b).doesNotContain("<script");
                    assertThat((String) b).doesNotContain("onerror");
                    assertThat((String) b).contains("안녕");
                });
    }

    /** slug 중복 → 409. */
    @Test
    void page_duplicateSlug_returns409() {
        createPage("dup", "원본");
        editor().post().uri("/api/admin/pages")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "dup", "title", "중복"))
                .exchange().expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");
    }

    /** 비공개 페이지 공개 GET → 404. */
    @Test
    void page_unpublished_publicReturns404() {
        long id = createPage("draft", "임시");
        editor().put().uri("/api/admin/pages/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "draft", "title", "임시", "published", false))
                .exchange().expectStatus().isOk();

        client.get().uri("/api/pages/{slug}", "draft")
                .exchange().expectStatus().isNotFound();
    }

    /** 미존재 페이지 공개 GET → 404. */
    @Test
    void page_missing_publicReturns404() {
        client.get().uri("/api/pages/{slug}", "nope")
                .exchange().expectStatus().isNotFound();
    }

    /** 페이지 삭제 → 204. */
    @Test
    void page_delete_returns204() {
        long id = createPage("temp", "삭제대상");
        editor().delete().uri("/api/admin/pages/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange().expectStatus().isNoContent();
    }

    // ─────────────────────────────── M21.2 시스템 페이지 + 토큰 ───────────────────────────────

    /** 공개 GET 의 body 토큰은 settings 값으로 치환된다(siteName=branding.nameKo, email=business_info.email). */
    @Test
    void page_publicBody_resolvesTokens() {
        setBranding("와우인포");
        setBusinessInfo("contact@wow.example", "강책임");
        insertSystemPage("privacy", "개인정보처리방침",
                "<p>〈{{siteName}}〉 운영 — 책임자 {{privacyOfficer}} · <a href=\"mailto:{{email}}\">{{email}}</a></p>");

        client.get().uri("/api/pages/{slug}", "privacy")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.body").value(b -> {
                    String body = (String) b;
                    assertThat(body).contains("와우인포");
                    assertThat(body).contains("강책임");
                    assertThat(body).contains("contact@wow.example");
                    assertThat(body).doesNotContain("{{");
                });
    }

    /** 미설정 토큰은 빈 문자열로 치환(법적 페이지가 깨지지 않게 자리만 비움). */
    @Test
    void page_publicBody_unsetTokensBecomeEmpty() {
        // settings 없음 — 모든 토큰이 빈 문자열.
        insertSystemPage("contact", "문의하기", "<p>이메일: {{email}}</p>");

        client.get().uri("/api/pages/{slug}", "contact")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.body").value(b -> {
                    String body = (String) b;
                    assertThat(body).doesNotContain("{{");
                    assertThat(body).contains("<p>이메일: </p>");
                });
    }

    /** 치환값은 HTML 이스케이프된다(settings 값에 XSS 페이로드가 들어와도 본문 구조에 주입 안 됨). */
    @Test
    void page_publicBody_escapesTokenValues() {
        setBranding("<script>alert(1)</script>");
        insertSystemPage("about", "소개", "<p>{{siteName}}</p>");

        client.get().uri("/api/pages/{slug}", "about")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.body").value(b -> {
                    String body = (String) b;
                    assertThat(body).doesNotContain("<script");
                    assertThat(body).contains("&lt;script");
                });
    }

    /** 관리 GET 은 raw body(토큰 그대로 — 편집용) + system=true 노출. */
    @Test
    void adminGet_returnsRawBodyAndSystemFlag() {
        setBranding("와우인포");
        long id = insertSystemPage("terms", "이용약관", "<p>〈{{siteName}}〉 약관</p>");

        editor().get().uri("/api/admin/pages/{id}", id)
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.system").isEqualTo(true)
                .jsonPath("$.body").value(b -> assertThat((String) b).contains("{{siteName}}"));
    }

    /** 일반 페이지는 system=false. */
    @Test
    void adminGet_normalPage_systemFalse() {
        long id = createPage("normal", "일반");
        editor().get().uri("/api/admin/pages/{id}", id)
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.system").isEqualTo(false);
    }

    /** 시스템 페이지 삭제 금지 → 409. */
    @Test
    void systemPage_delete_returns409() {
        long id = insertSystemPage("privacy", "개인정보처리방침", "<p>x</p>");
        editor().delete().uri("/api/admin/pages/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange().expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");

        // 여전히 존재.
        Long count = db.sql("SELECT COUNT(*) FROM page WHERE id = :id").bind("id", id)
                .map(row -> row.get(0, Long.class)).one().block();
        assertThat(count).isEqualTo(1L);
    }

    /** 시스템 페이지 slug 변경 시도는 무시(기존 slug 유지) — body/published 는 수정됨. */
    @Test
    void systemPage_slugChange_ignored_bodyEditable() {
        long id = insertSystemPage("about", "소개", "<p>원본</p>");
        editor().put().uri("/api/admin/pages/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "hacked", "title", "소개 수정",
                        "body", "<p>새 본문</p>", "system", false))
                .exchange().expectStatus().isOk()
                .expectBody()
                // slug 잠금(요청 hacked 무시), system 불변(요청 false 무시), body 수정 반영.
                .jsonPath("$.slug").isEqualTo("about")
                .jsonPath("$.system").isEqualTo(true)
                .jsonPath("$.title").isEqualTo("소개 수정")
                .jsonPath("$.body").value(b -> assertThat((String) b).contains("새 본문"));

        // 원래 slug 로 여전히 접근 가능.
        client.get().uri("/api/pages/{slug}", "about")
                .exchange().expectStatus().isOk();
        client.get().uri("/api/pages/{slug}", "hacked")
                .exchange().expectStatus().isNotFound();
    }

    // ─────────────────────────────── 푸터 그룹/링크 ───────────────────────────────

    /**
     * 푸터 그룹 + 링크(내부/외부) 생성 → 공개 푸터 구조 검증.
     * 내부 링크 href=/p/{slug}, 외부 링크 href=원본. 그룹·링크 sort_order 순.
     */
    @Test
    void footer_groupsAndLinks_publicStructure() {
        long g1 = createGroup("회사", 0);
        long g2 = createGroup("정책", 1);

        createPage("company", "회사소개");
        createLinkInternal(g1, "회사소개", "company", 0);
        createLinkExternal(g1, "블로그", "https://blog.example.com", 1);
        createLinkInternal(g2, "이용약관", "terms", 0);

        client.get().uri("/api/footer")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.length()").isEqualTo(2)
                .jsonPath("$[0].title").isEqualTo("회사")
                .jsonPath("$[0].links.length()").isEqualTo(2)
                .jsonPath("$[0].links[0].label").isEqualTo("회사소개")
                .jsonPath("$[0].links[0].href").isEqualTo("/p/company")
                .jsonPath("$[0].links[1].href").isEqualTo("https://blog.example.com")
                .jsonPath("$[1].title").isEqualTo("정책")
                .jsonPath("$[1].links[0].href").isEqualTo("/p/terms");
    }

    /** 링크는 page_slug/external_href 중 정확히 하나 — 둘 다 지정 시 422. */
    @Test
    void footer_link_bothTargets_returns422() {
        long g = createGroup("g", 0);
        editor().post().uri("/api/admin/footer/links")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("groupId", g, "label", "둘다",
                        "pageSlug", "x", "externalHref", "https://y.com"))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** 링크는 둘 다 없으면 422. */
    @Test
    void footer_link_noTarget_returns422() {
        long g = createGroup("g2", 0);
        editor().post().uri("/api/admin/footer/links")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("groupId", g, "label", "없음"))
                .exchange().expectStatus().isEqualTo(422);
    }

    /** externalHref 위험 스킴(javascript:) → 422 (HtmlSanitizer.isAllowedLinkHref 정책 정합). */
    @Test
    void footer_link_dangerousScheme_returns422() {
        long g = createGroup("g3", 0);
        editor().post().uri("/api/admin/footer/links")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("groupId", g, "label", "xss",
                        "externalHref", "javascript:alert(1)"))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** 미존재 그룹에 링크 생성 → 404. */
    @Test
    void footer_link_unknownGroup_returns404() {
        editor().post().uri("/api/admin/footer/links")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("groupId", 999999L, "label", "x", "externalHref", "https://z.com"))
                .exchange().expectStatus().isEqualTo(404);
    }

    /** 그룹 reorder — ids 순서대로 sort_order(0-based) 일괄 갱신. */
    @Test
    void footer_group_reorder_atomic() {
        long a = createGroup("aa", 10);
        long b = createGroup("bb", 20);
        long c = createGroup("cc", 30);

        editor().put().uri("/api/admin/footer/groups/order")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("ids", List.of(c, b, a)))
                .exchange().expectStatus().isOk();

        assertThat(groupSortOrder(c)).isZero();
        assertThat(groupSortOrder(b)).isEqualTo(1);
        assertThat(groupSortOrder(a)).isEqualTo(2);
    }

    /** 그룹 reorder 미존재 id → 404, 부분 적용 없음. */
    @Test
    void footer_group_reorder_unknownId_returns404_noPartial() {
        long a = createGroup("xa", 10);
        int before = groupSortOrder(a);
        editor().put().uri("/api/admin/footer/groups/order")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("ids", List.of(a, 999999L)))
                .exchange().expectStatus().isEqualTo(404);
        assertThat(groupSortOrder(a)).isEqualTo(before);
    }

    /** 링크 reorder — 한 그룹 내 ids 순서대로 sort_order 일괄 갱신. */
    @Test
    void footer_link_reorder_atomic() {
        long g = createGroup("links", 0);
        long l1 = createLinkExternal(g, "1", "https://a.com", 0);
        long l2 = createLinkExternal(g, "2", "https://b.com", 1);
        long l3 = createLinkExternal(g, "3", "https://c.com", 2);

        editor().put().uri("/api/admin/footer/links/order")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("ids", List.of(l3, l1, l2)))
                .exchange().expectStatus().isOk();

        assertThat(linkSortOrder(l3)).isZero();
        assertThat(linkSortOrder(l1)).isEqualTo(1);
        assertThat(linkSortOrder(l2)).isEqualTo(2);
    }

    /** 그룹 삭제 시 자식 링크 CASCADE 삭제. */
    @Test
    void footer_group_delete_cascadesLinks() {
        long g = createGroup("cascade", 0);
        long l = createLinkExternal(g, "x", "https://x.com", 0);
        assertThat(linkExists(l)).isTrue();

        editor().delete().uri("/api/admin/footer/groups/{id}", g)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange().expectStatus().isNoContent();

        assertThat(linkExists(l)).isFalse();
    }

    // ─────────────────────────────── 권한 매트릭스 ───────────────────────────────

    /** 무인증으로 관리 페이지 API → 401. */
    @Test
    void admin_pages_unauthenticated_returns401() {
        client.get().uri("/api/admin/pages")
                .exchange().expectStatus().isUnauthorized();
    }

    /** 무인증으로 관리 푸터 API → 401. */
    @Test
    void admin_footer_unauthenticated_returns401() {
        client.get().uri("/api/admin/footer/groups")
                .exchange().expectStatus().isUnauthorized();
    }

    /** 공개 footer/pages 는 무인증 허용(빈 푸터 200). */
    @Test
    void public_footer_unauthenticated_ok() {
        client.get().uri("/api/footer")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(0);
    }

    // ─────────────────────────────── 헬퍼 ───────────────────────────────

    private long createPage(String slug, String title) {
        Map<String, Object> body = new HashMap<>();
        body.put("slug", slug);
        body.put("title", title);
        editor().post().uri("/api/admin/pages")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(body).exchange().expectStatus().isCreated();
        return db.sql("SELECT id FROM page WHERE slug = :slug").bind("slug", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    /** 시스템 페이지(system=true) 직접 시드 — V9 시드가 부모 @AfterEach 로 비워지므로 테스트가 자체 주입. */
    private long insertSystemPage(String slug, String title, String body) {
        return db.sql("""
                        INSERT INTO page (slug, title, body, sort_order, published, system,
                                          created_at, updated_at)
                        VALUES (:slug, :title, :body, 0, true, true, now(), now())
                        RETURNING id
                        """)
                .bind("slug", slug).bind("title", title).bind("body", body)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    /** branding(nameKo) site_setting 시드(JSONB) — 토큰 siteName 출처. */
    private void setBranding(String nameKo) {
        String json = "{\"nameKo\":" + jsonString(nameKo)
                + ",\"logoMode\":\"monogram\",\"monogram\":\"와\"}";
        upsertSetting("branding", json);
    }

    /** business_info site_setting 시드(JSONB) — 토큰 email/privacyOfficer 등 출처. */
    private void setBusinessInfo(String email, String privacyOfficer) {
        String json = "{\"companyName\":\"와우\",\"ceo\":\"강대표\",\"bizRegNo\":\"123\","
                + "\"address\":\"서울\",\"email\":" + jsonString(email)
                + ",\"privacyOfficer\":" + jsonString(privacyOfficer) + "}";
        upsertSetting("business_info", json);
    }

    private void upsertSetting(String key, String json) {
        db.sql("""
                        INSERT INTO site_setting (key, value, updated_by, updated_at)
                        VALUES (:key, CAST(:val AS jsonb), 1, now())
                        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
                        """)
                .bind("key", key).bind("val", json)
                .fetch().rowsUpdated().block();
    }

    /** 최소 JSON 문자열 리터럴 인코딩(따옴표·백슬래시만 이스케이프 — 테스트 입력 한정). */
    private static String jsonString(String raw) {
        return "\"" + raw.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    private long createGroup(String title, int sortOrder) {
        return ((Number) editor().post().uri("/api/admin/footer/groups")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("title", title, "sortOrder", sortOrder))
                .exchange().expectStatus().isCreated()
                .returnResult(Map.class).getResponseBody().blockFirst().get("id")).longValue();
    }

    private long createLinkInternal(long groupId, String label, String pageSlug, int sortOrder) {
        return ((Number) editor().post().uri("/api/admin/footer/links")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("groupId", groupId, "label", label,
                        "pageSlug", pageSlug, "sortOrder", sortOrder))
                .exchange().expectStatus().isCreated()
                .returnResult(Map.class).getResponseBody().blockFirst().get("id")).longValue();
    }

    private long createLinkExternal(long groupId, String label, String href, int sortOrder) {
        return ((Number) editor().post().uri("/api/admin/footer/links")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("groupId", groupId, "label", label,
                        "externalHref", href, "sortOrder", sortOrder))
                .exchange().expectStatus().isCreated()
                .returnResult(Map.class).getResponseBody().blockFirst().get("id")).longValue();
    }

    private int groupSortOrder(long id) {
        return db.sql("SELECT sort_order FROM footer_group WHERE id = :id").bind("id", id)
                .map(row -> row.get("sort_order", Integer.class)).one().block();
    }

    private int linkSortOrder(long id) {
        return db.sql("SELECT sort_order FROM footer_link WHERE id = :id").bind("id", id)
                .map(row -> row.get("sort_order", Integer.class)).one().block();
    }

    private boolean linkExists(long id) {
        Long count = db.sql("SELECT COUNT(*) FROM footer_link WHERE id = :id").bind("id", id)
                .map(row -> row.get(0, Long.class)).one().block();
        return count != null && count > 0;
    }
}
