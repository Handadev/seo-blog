package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * GET /api/posts/ranking 통합테스트 (api-spec §4.4) — view_count DESC, PUBLISHED 만, limit 1~12.
 */
class PostRankingIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void seed() {
        client = WebTestClient.bindToApplicationContext(context).build();

        exec("DELETE FROM post_tag");
        exec("DELETE FROM review_detail");
        exec("DELETE FROM post");

        long carId = categoryId("car");
        long itId = categoryId("it");

        insertPost(21, "low", carId, "PUBLISHED", 100);
        insertPost(22, "high", carId, "PUBLISHED", 9000);
        insertPost(23, "mid", itId, "PUBLISHED", 3000);
        insertPost(24, "draft-high", carId, "DRAFT", 99999); // 제외돼야 함
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, long categoryId, String status, long viewCount) {
        db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, 'ARTICLE', :cat, :status, 'STANDARD', :slug, '<p>x</p>',
                        1, :vc, '2026-06-01T00:00:00Z', true)
                """)
                .bind("id", id).bind("slug", slug).bind("cat", categoryId)
                .bind("status", status).bind("vc", viewCount)
                .fetch().rowsUpdated().block();
    }

    @Test
    void ranking_orderedByViewCountDesc_excludesDraft() {
        client.get().uri("/api/posts/ranking")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().exists("Cache-Control")
                .expectBody()
                .jsonPath("$.content.length()").isEqualTo(3) // draft 제외
                .jsonPath("$.content[0].slug").isEqualTo("high")   // 9000
                .jsonPath("$.content[1].slug").isEqualTo("mid")    // 3000
                .jsonPath("$.content[2].slug").isEqualTo("low");   // 100
    }

    @Test
    void ranking_limit() {
        client.get().uri("/api/posts/ranking?limit=2")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content.length()").isEqualTo(2)
                .jsonPath("$.content[0].slug").isEqualTo("high");
    }

    @Test
    void ranking_categoryFilter() {
        client.get().uri("/api/posts/ranking?category=it")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content.length()").isEqualTo(1)
                .jsonPath("$.content[0].slug").isEqualTo("mid");
    }

    @Test
    void ranking_limitTooHigh_422() {
        client.get().uri("/api/posts/ranking?limit=13")
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED")
                .jsonPath("$.error.fields.limit").exists();
    }

    @Test
    void ranking_limitZero_422() {
        client.get().uri("/api/posts/ranking?limit=0")
                .exchange()
                .expectStatus().isEqualTo(422);
    }
}
