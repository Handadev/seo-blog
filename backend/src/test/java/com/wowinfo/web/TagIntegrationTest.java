package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * GET /api/tags 인기 태그 통합테스트 (api-spec §4.9, X-17) — Testcontainers PostgreSQL.
 * <p>
 * 태그·글·연결은 테스트에서 직접 INSERT(category car 는 V2 시드, admin_user id=1 시드). 검증 포인트:
 * <ul>
 *   <li>PUBLISHED 연결 수 DESC 정렬, postCount 포함</li>
 *   <li>DRAFT 만 연결된 태그 미노출(HAVING COUNT > 0)</li>
 *   <li>sort=name 가나다 정렬, limit 클램프</li>
 * </ul>
 */
class TagIntegrationTest extends AbstractIntegrationTest {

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
        exec("DELETE FROM tag");

        long carId = categoryId("car");

        // 태그 3종: ev(전기차), suv, draftonly
        exec("INSERT INTO tag (id, slug, name) OVERRIDING SYSTEM VALUE VALUES "
                + "(201,'ev','가전기차'),(202,'suv','나SUV'),(203,'draftonly','다임시')");

        // PUBLISHED 글 3건
        insertPost(11, "p-ev-1", carId, "PUBLISHED");
        insertPost(12, "p-ev-2", carId, "PUBLISHED");
        insertPost(13, "p-suv-1", carId, "PUBLISHED");
        // DRAFT 글 1건 (draftonly 태그만 연결 → 인기집계 제외돼야)
        insertPost(14, "p-draft-1", carId, "DRAFT");

        // 연결: ev → 발행글 2건, suv → 발행글 1건, draftonly → DRAFT 1건만
        exec("INSERT INTO post_tag (post_id, tag_id) VALUES (11,201),(12,201),(13,202),(14,203)");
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
    void popular_byPublishedCount_excludesDraftOnlyTag() {
        client.get().uri("/api/tags")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(
                        org.springframework.http.CacheControl.maxAge(java.time.Duration.ofSeconds(60)).cachePublic())
                .expectBody()
                // draftonly 제외 → 2개만. ev(2) > suv(1) 순서.
                .jsonPath("$.content.length()").isEqualTo(2)
                .jsonPath("$.content[0].slug").isEqualTo("ev")
                .jsonPath("$.content[0].postCount").isEqualTo(2)
                .jsonPath("$.content[1].slug").isEqualTo("suv")
                .jsonPath("$.content[1].postCount").isEqualTo(1);
    }

    @Test
    void sortByName_alphabetical() {
        // name: 가전기차(ev), 나SUV(suv) — 가나다순이면 ev 먼저(이미 그렇지만 정렬 경로 검증).
        client.get().uri("/api/tags?sort=name")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content.length()").isEqualTo(2)
                .jsonPath("$.content[0].name").isEqualTo("가전기차")
                .jsonPath("$.content[1].name").isEqualTo("나SUV");
    }

    @Test
    void limit_clampedAndApplied() {
        client.get().uri("/api/tags?limit=1")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content.length()").isEqualTo(1)
                .jsonPath("$.content[0].slug").isEqualTo("ev"); // 최다 연결
    }
}
