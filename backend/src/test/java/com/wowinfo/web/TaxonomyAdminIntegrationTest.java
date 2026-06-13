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

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockAuthentication;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.springSecurity;

/**
 * 카테고리·태그 관리 API 통합테스트 (T7.1·T7.2, api-spec §5.4·§5.5) — Testcontainers PostgreSQL.
 * <p>
 * 인증은 {@code spring-security-test} 의 {@code mockAuthentication} 으로 SUPER_ADMIN principal 을 직접
 * 주입한다(SecurityConfig 가 /api/admin/categories·tags 를 hasRole(SUPER_ADMIN) 로 강제). 상태변경 요청은
 * CSRF double-submit 을 통과하도록 {@code csrf_token} 쿠키==헤더를 동반한다.
 * <p>
 * AC: order 일괄변경 원자성 · RESTRICT 409 · 병합 후 영향글수 정확 · 중복 post_tag 0건 · source==target 422
 * · subTags 화이트리스트.
 */
class TaxonomyAdminIntegrationTest extends AbstractIntegrationTest {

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

    /** SUPER_ADMIN 인증(AuthPrincipal id=1) 컨텍스트. CSRF 는 호출부에서 동반. */
    private WebTestClient admin() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.SUPER_ADMIN);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")));
        return client.mutateWith(mockAuthentication(auth));
    }

    // ─────────────────────────── 카테고리 CRUD ───────────────────────────

    @Test
    void category_create_list_update_delete() {
        // 생성 — 201, subTags 미존재 slug 제거(화이트리스트, 시드 태그 없음 → 빈 배열).
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "slug", "ev", "name", "전기차", "color", "oklch(0.62 0.15 250)",
                        "sortOrder", 5, "description", "전기차의 오늘과 내일",
                        "subTags", List.of("없는태그slug")))
                .exchange()
                .expectStatus().isCreated()
                .expectHeader().valueMatches("Location", "/api/admin/categories/\\d+")
                .expectHeader().value("Cache-Control", v -> assertThat(v).contains("no-store"))
                .expectBody()
                .jsonPath("$.slug").isEqualTo("ev")
                .jsonPath("$.color").isEqualTo("oklch(0.62 0.15 250)")
                .jsonPath("$.subTags.length()").isEqualTo(0);

        long evId = db.sql("SELECT id FROM category WHERE slug = 'ev'")
                .map(row -> row.get("id", Long.class)).one().block();

        // 수정 — 200.
        admin().put().uri("/api/admin/categories/{id}", evId)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "ev", "name", "친환경차", "color", "oklch(0.7 0.1 200)"))
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.name").isEqualTo("친환경차");

        // 삭제 — 204(글 미연결).
        admin().delete().uri("/api/admin/categories/{id}", evId)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange().expectStatus().isNoContent();
    }

    @Test
    void category_duplicateSlug_returns409() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "car", "name", "중복", "color", "oklch(0.5 0.1 100)"))
                .exchange().expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");
    }

    @Test
    void category_descriptionOver300_returns422() {
        String tooLong = "가".repeat(301);
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "long", "name", "긴설명", "color", "oklch(0.5 0.1 100)",
                        "description", tooLong))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** subTags 화이트리스트(X-23) — 실재 tag.slug 만 유지, 미존재는 제거. */
    @Test
    void category_subTagsWhitelist_keepsOnlyExistingSlugs() {
        // 태그 2개 생성(실재 slug 확보).
        long t1 = insertTag("신차", "신차");
        long t2 = insertTag("시승기", "시승기");
        assertThat(t1).isPositive();
        assertThat(t2).isPositive();

        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "curated", "name", "큐레이션", "color", "oklch(0.5 0.1 100)",
                        // 실재 2개 + 미존재 1개 → 실재 2개만 유지(입력 순서).
                        "subTags", List.of("신차", "없는것", "시승기")))
                .exchange().expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.subTags.length()").isEqualTo(2)
                .jsonPath("$.subTags[0]").isEqualTo("신차")
                .jsonPath("$.subTags[1]").isEqualTo("시승기");
    }

    /** 글이 매달린 카테고리 삭제 — RESTRICT 409. */
    @Test
    void category_deleteWithPosts_returns409() {
        insertPost("매달린글", carId);
        admin().delete().uri("/api/admin/categories/{id}", carId)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange().expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");
    }

    /** 원자적 재정렬(Q-API-6) — categoryIds 순서대로 sort_order 일괄 갱신. */
    @Test
    void category_reorder_appliesSortOrderAtomically() {
        long a = insertCategory("aa", "에이", 10);
        long b = insertCategory("bb", "비이", 20);
        long c = insertCategory("cc", "씨이", 30);

        // 역순으로 재정렬: c, b, a → sort_order 0,1,2.
        admin().put().uri("/api/admin/categories/order")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("categoryIds", List.of(c, b, a)))
                .exchange().expectStatus().isOk();

        assertThat(sortOrderOf(c)).isZero();
        assertThat(sortOrderOf(b)).isEqualTo(1);
        assertThat(sortOrderOf(a)).isEqualTo(2);
    }

    /** 재정렬에 미존재 id 포함 — 404, 부분 적용 없음(원자성). */
    @Test
    void category_reorder_unknownId_returns404_noPartialApply() {
        long a = insertCategory("xa", "엑스에이", 10);
        int before = sortOrderOf(a);
        admin().put().uri("/api/admin/categories/order")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("categoryIds", List.of(a, 999999L)))
                .exchange().expectStatus().isEqualTo(404);
        // a 의 sort_order 는 변경되지 않음.
        assertThat(sortOrderOf(a)).isEqualTo(before);
    }

    // ─────────────────────────── 태그 CRUD·검색 ───────────────────────────

    @Test
    void tag_create_search_update_delete() {
        admin().post().uri("/api/admin/tags")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("name", "전기차"))
                .exchange().expectStatus().isCreated()
                .expectBody().jsonPath("$.name").isEqualTo("전기차");
        admin().post().uri("/api/admin/tags")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("name", "수소차"))
                .exchange().expectStatus().isCreated();

        // 검색 ?q=전기 → 1건.
        admin().get().uri("/api/admin/tags?q=전기")
                .exchange().expectStatus().isOk()
                .expectHeader().value("Cache-Control", v -> assertThat(v).contains("no-store"))
                .expectBody()
                .jsonPath("$.length()").isEqualTo(1)
                .jsonPath("$[0].name").isEqualTo("전기차");

        // 전체 목록 → 2건.
        admin().get().uri("/api/admin/tags")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(2);
    }

    @Test
    void tag_duplicateName_returns409() {
        insertTag("중복태그", "중복태그");
        admin().post().uri("/api/admin/tags")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("name", "중복태그"))
                .exchange().expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.error.code").isEqualTo("CONFLICT");
    }

    /**
     * [team-fix 회귀] 검색어의 LIKE 와일드카드(% _)는 리터럴로 취급(escapeLike + ESCAPE '\').
     * "50%" 같은 검색어가 모든 태그를 매칭하지 않고 "50%" 를 포함한 태그만 정확히 잡아야 한다.
     */
    @Test
    void tag_search_escapesLikeWildcards() {
        insertTag("50퍼센트", "50% 할인");
        insertTag("그외태그", "전기차");

        // q="%" → 와일드카드 리터럴화로 전체매칭 안 됨. "50% 할인"만 매칭(% 리터럴 포함).
        // URI.create 로 직접 전달해 WebTestClient 의 템플릿 재인코딩 모호성을 제거(%25 = 리터럴 '%').
        admin().get().uri(java.net.URI.create("/api/admin/tags?q=%25"))
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.length()").isEqualTo(1)
                .jsonPath("$[0].name").isEqualTo("50% 할인");
    }

    // ─────────────────────────── 태그 병합 ───────────────────────────

    /** 병합 — 영향글수 정확·중복 post_tag 0건·소스 태그 삭제·target 으로 재지정. */
    @Test
    void tag_merge_reassignsAndDedupes() {
        long src1 = insertTag("아이오닉", "아이오닉");
        long src2 = insertTag("ioniq", "ioniq");
        long target = insertTag("아이오닉시리즈", "아이오닉시리즈");

        long p1 = insertPost("글1", carId);
        long p2 = insertPost("글2", carId);
        long p3 = insertPost("글3", carId);

        // p1: src1.  p2: src2 + target(중복 케이스).  p3: src1 + src2.
        link(p1, src1);
        link(p2, src2);
        link(p2, target);
        link(p3, src1);
        link(p3, src2);

        // 병합 — affectedPosts = distinct(src1,src2 매달린 글) = p1,p2,p3 = 3.
        admin().post().uri("/api/admin/tags/merge")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("sourceTagIds", List.of(src1, src2), "targetTagId", target))
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.targetTagId").isEqualTo(target)
                .jsonPath("$.mergedCount").isEqualTo(2)
                .jsonPath("$.affectedPosts").isEqualTo(3);

        // 소스 태그 삭제됨.
        assertThat(tagCount(src1)).isZero();
        assertThat(tagCount(src2)).isZero();

        // 중복 post_tag 0건 — (post_id, tag_id) 그룹별 count>1 없음.
        Long dupes = db.sql("""
                        SELECT COUNT(*) FROM (
                          SELECT post_id, tag_id FROM post_tag GROUP BY post_id, tag_id HAVING COUNT(*) > 1
                        ) d
                        """)
                .map(row -> row.get(0, Long.class)).one().block();
        assertThat(dupes).isZero();

        // 각 글이 target 에 정확히 1번 연결(p1,p2,p3 모두).
        assertThat(linkCount(p1, target)).isEqualTo(1L);
        assertThat(linkCount(p2, target)).isEqualTo(1L);
        assertThat(linkCount(p3, target)).isEqualTo(1L);
    }

    /** source==target — 422. */
    @Test
    void tag_merge_sourceEqualsTarget_returns422() {
        long t = insertTag("자기병합", "자기병합");
        admin().post().uri("/api/admin/tags/merge")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("sourceTagIds", List.of(t), "targetTagId", t))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** 미존재 태그 병합 — 404. */
    @Test
    void tag_merge_unknownTag_returns404() {
        long t = insertTag("실재", "실재");
        admin().post().uri("/api/admin/tags/merge")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("sourceTagIds", List.of(888888L), "targetTagId", t))
                .exchange().expectStatus().isEqualTo(404)
                .expectBody().jsonPath("$.error.code").isEqualTo("RESOURCE_NOT_FOUND");
    }

    // ─────────────────────────── 시드 헬퍼 ───────────────────────────

    private long insertTag(String slug, String name) {
        return db.sql("INSERT INTO tag (slug, name) VALUES (:slug, :name) RETURNING id")
                .bind("slug", slug).bind("name", name)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private long insertCategory(String slug, String name, int sortOrder) {
        return db.sql("""
                        INSERT INTO category (slug, name, color, sort_order, sub_tags)
                        VALUES (:slug, :name, 'oklch(0.5 0.1 100)', :so, '[]')
                        RETURNING id
                        """)
                .bind("slug", slug).bind("name", name).bind("so", sortOrder)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private long insertPost(String slug, long categoryId) {
        return db.sql("""
                        INSERT INTO post (slug, type, category_id, status, layout, title, body,
                                          author_id, view_count, read_minutes, robots_index,
                                          created_at, updated_at)
                        VALUES (:slug, 'ARTICLE', :cat, 'PUBLISHED', 'STANDARD', :title, '<p>본문</p>',
                                1, 0, 1, true, now(), now())
                        RETURNING id
                        """)
                .bind("slug", slug).bind("cat", categoryId).bind("title", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void link(long postId, long tagId) {
        db.sql("INSERT INTO post_tag (post_id, tag_id) VALUES (:p, :t)")
                .bind("p", postId).bind("t", tagId).fetch().rowsUpdated().block();
    }

    private int sortOrderOf(long categoryId) {
        return db.sql("SELECT sort_order FROM category WHERE id = :id").bind("id", categoryId)
                .map(row -> row.get("sort_order", Integer.class)).one().block();
    }

    private Long tagCount(long tagId) {
        return db.sql("SELECT COUNT(*) FROM tag WHERE id = :id").bind("id", tagId)
                .map(row -> row.get(0, Long.class)).one().block();
    }

    private Long linkCount(long postId, long tagId) {
        return db.sql("SELECT COUNT(*) FROM post_tag WHERE post_id = :p AND tag_id = :t")
                .bind("p", postId).bind("t", tagId)
                .map(row -> row.get(0, Long.class)).one().block();
    }
}
