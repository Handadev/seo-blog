package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * GET /api/redirects/{oldSlug} 통합테스트 (api-spec §4.10, X-6/X-15) — Testcontainers PostgreSQL.
 * <p>
 * post·post_redirect 는 테스트에서 직접 INSERT(category car 시드, admin_user id=1 시드). 검증 포인트:
 * <ul>
 *   <li>slug 2회 변경(old1, old2 → 동일 post)에서도 1회 조회로 최신 slug 반환(체인 해소)</li>
 *   <li>대상 글 DRAFT → 404 RESOURCE_NOT_FOUND</li>
 *   <li>매핑 없음 → 404 RESOURCE_NOT_FOUND</li>
 * </ul>
 */
class RedirectIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void seed() {
        client = WebTestClient.bindToApplicationContext(context).build();

        exec("DELETE FROM post_redirect");
        exec("DELETE FROM post_tag");
        exec("DELETE FROM review_detail");
        exec("DELETE FROM post");

        long carId = categoryId("car");

        // PUBLISHED 글 — 현재 slug = current-slug
        insertPost(21, "current-slug", carId, "PUBLISHED");
        // DRAFT 글 — 대상 비공개 케이스
        insertPost(22, "draft-current", carId, "DRAFT");

        // slug 2회 변경 체인: old-1, old-2 둘 다 post 21(현재 current-slug)을 가리킴.
        exec("INSERT INTO post_redirect (old_slug, post_id) VALUES "
                + "('old-1', 21), ('old-2', 21)");
        // DRAFT 글을 가리키는 매핑
        exec("INSERT INTO post_redirect (old_slug, post_id) VALUES ('old-draft', 22)");
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, long categoryId, String status) {
        db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, 'ARTICLE', :cat, :status, 'STANDARD', :slug, '<p>x</p>',
                        1, 0, CAST('2026-06-10T00:00:00Z' AS timestamptz), true)
                """)
                .bind("id", id).bind("slug", slug).bind("cat", categoryId).bind("status", status)
                .fetch().rowsUpdated().block();
    }

    @Test
    void resolve_chain_returnsCurrentSlug_inOneCall() {
        // old-2(가장 최근 변경 전 slug)도 항상 현재 slug 반환
        client.get().uri("/api/redirects/old-2")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.oldSlug").isEqualTo("old-2")
                .jsonPath("$.slug").isEqualTo("current-slug");

        // old-1(더 오래된 slug)도 동일하게 현재 slug
        client.get().uri("/api/redirects/old-1")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.slug").isEqualTo("current-slug");
    }

    @Test
    void resolve_targetDraft_404() {
        client.get().uri("/api/redirects/old-draft")
                .exchange()
                .expectStatus().isNotFound()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("RESOURCE_NOT_FOUND");
    }

    @Test
    void resolve_noMapping_404() {
        client.get().uri("/api/redirects/does-not-exist")
                .exchange()
                .expectStatus().isNotFound()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("RESOURCE_NOT_FOUND");
    }
}
