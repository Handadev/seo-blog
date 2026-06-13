package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * GET /api/posts/{slug} 상세 통합테스트 (api-spec §4.2) — Testcontainers PostgreSQL.
 * 픽스처는 테스트 내 직접 INSERT(V100 미적재). admin_user id=1, category car 는 V2 시드 존재.
 */
class PostDetailIntegrationTest extends AbstractIntegrationTest {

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
        exec("INSERT INTO tag (id, slug, name) OVERRIDING SYSTEM VALUE VALUES (201,'전기차','전기차')");

        long carId = categoryId("car");

        // REVIEW (한글 slug) PUBLISHED
        insertPost(11, "모델y-시승기", "REVIEW", carId, "PUBLISHED", "모델 Y 시승기", "2026-06-08T02:00:00Z");
        db.sql("""
                INSERT INTO review_detail (post_id, overall_score, verdict_title, subject_name,
                                           score_bars, pros, cons, quick_specs, spec_table)
                VALUES (11, 4.5, '완성도', '테슬라 모델 Y',
                        '[{"label":"주행","score":4.5}]', '["조용함"]', '["계기판 부재"]',
                        '[{"label":"가격","value":"5499만원"}]',
                        '[{"group":"파워트레인","rows":[{"label":"구동","value":"AWD"}]}]')
                """).fetch().rowsUpdated().block();
        exec("INSERT INTO post_tag (post_id, tag_id) VALUES (11,201)");

        // ARTICLE PUBLISHED
        insertPost(12, "아이오닉9-공개", "ARTICLE", carId, "PUBLISHED", "아이오닉 9 공개", "2026-06-10T01:00:00Z");

        // DRAFT
        insertPost(13, "임시-글", "ARTICLE", carId, "DRAFT", "임시 글", null);

        // 예약(DRAFT + 미래)
        insertPost(14, "예약-글", "ARTICLE", carId, "DRAFT", "예약 글", "2099-01-01T00:00:00Z");
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, String type, long categoryId, String status,
                            String title, String publishedAt) {
        var spec = db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, :type, :cat, :status, 'STANDARD', :title, '<p>본문</p>',
                        1, 100, CAST(:pub AS timestamptz), true)
                """)
                .bind("id", id).bind("slug", slug).bind("type", type).bind("cat", categoryId)
                .bind("status", status).bind("title", title);
        spec = (publishedAt == null)
                ? spec.bindNull("pub", String.class)
                : spec.bind("pub", publishedAt);
        spec.fetch().rowsUpdated().block();
    }

    @Test
    void review_includesReviewBlockAndTagsAndAuthor() {
        client.get().uri("/api/posts/{slug}", "모델y-시승기")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().exists("Cache-Control")
                .expectBody()
                .jsonPath("$.slug").isEqualTo("모델y-시승기")
                .jsonPath("$.type").isEqualTo("REVIEW")
                .jsonPath("$.status").isEqualTo("PUBLISHED")
                .jsonPath("$.body").isEqualTo("<p>본문</p>")
                .jsonPath("$.category.slug").isEqualTo("car")
                .jsonPath("$.author.displayName").isEqualTo("운영자")
                .jsonPath("$.tags[0].slug").isEqualTo("전기차")
                .jsonPath("$.review.overallScore").isEqualTo(4.5)
                .jsonPath("$.review.verdictTitle").isEqualTo("완성도")
                .jsonPath("$.review.subjectName").isEqualTo("테슬라 모델 Y")
                .jsonPath("$.review.scoreBars[0].label").isEqualTo("주행")
                .jsonPath("$.review.pros[0]").isEqualTo("조용함")
                .jsonPath("$.review.quickSpecs[0].value").isEqualTo("5499만원")
                .jsonPath("$.review.specTable[0].group").isEqualTo("파워트레인")
                // 민감필드 미노출
                .jsonPath("$.author.passwordHash").doesNotExist()
                .jsonPath("$.author.otpSecret").doesNotExist()
                .jsonPath("$.author.username").doesNotExist();
    }

    @Test
    void article_hasNullReview() {
        client.get().uri("/api/posts/{slug}", "아이오닉9-공개")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.type").isEqualTo("ARTICLE")
                .jsonPath("$.review").doesNotExist()
                .jsonPath("$.publishedAt").isEqualTo("2026-06-10T01:00:00Z"); // ISO-8601 UTC
    }

    @Test
    void draft_returns404PostNotFound() {
        client.get().uri("/api/posts/{slug}", "임시-글")
                .exchange()
                .expectStatus().isNotFound()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("POST_NOT_FOUND");
    }

    @Test
    void scheduled_returns404() {
        client.get().uri("/api/posts/{slug}", "예약-글")
                .exchange()
                .expectStatus().isNotFound()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("POST_NOT_FOUND");
    }

    @Test
    void unknownSlug_returns404() {
        client.get().uri("/api/posts/{slug}", "없는-글")
                .exchange()
                .expectStatus().isNotFound()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("POST_NOT_FOUND");
    }
}
