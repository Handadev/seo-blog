package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.CacheControl;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.time.Duration;

/**
 * GET /api/reviews/categories 통합테스트 (M22) — Testcontainers PostgreSQL.
 * <p>
 * 발행된 리뷰(type=REVIEW AND status=PUBLISHED)를 가진 카테고리만 sort_order 순으로 반환하는지 검증한다.
 * 미발행 리뷰(DRAFT)·ARTICLE 만 있는 카테고리는 제외된다. 무인증 GET·public Cache-Control.
 * 테스트 프로파일은 V1/V2 만 적재(car/it/news 시드 존재)하므로 글은 직접 INSERT 한다.
 */
class ReviewCategoriesIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void seed() {
        client = WebTestClient.bindToApplicationContext(context).build();

        exec("DELETE FROM review_detail");
        exec("DELETE FROM post");

        long carId = categoryId("car");
        long itId = categoryId("it");
        long newsId = categoryId("news");

        // car: 발행된 리뷰 1건 → 포함돼야 함.
        insertPost(1, "car-review-1", "REVIEW", carId, "PUBLISHED");
        insertReview(1, "4.5");
        // car: 발행 ARTICLE(리뷰 카테고리 판정에 영향 없음, 이미 리뷰로 포함).
        insertPost(2, "car-article-1", "ARTICLE", carId, "PUBLISHED");
        // it: ARTICLE 만 발행 → 제외돼야 함.
        insertPost(3, "it-article-1", "ARTICLE", itId, "PUBLISHED");
        // it: 리뷰가 있으나 DRAFT(미발행) → 제외돼야 함.
        insertPost(4, "it-review-draft", "REVIEW", itId, "DRAFT");
        insertReview(4, "3.0");
        // news: 글 없음 → 제외돼야 함.
        // (news 카테고리는 시드에 존재하지만 발행 리뷰 0건)
        assert newsId > 0;
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, String type, long categoryId, String status) {
        db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, :type, :cat, :status, 'STANDARD', :slug, '<p>x</p>',
                        1, 0, CAST('2026-06-10T01:00:00Z' AS timestamptz), true)
                """)
                .bind("id", id).bind("slug", slug).bind("type", type).bind("cat", categoryId)
                .bind("status", status)
                .fetch().rowsUpdated().block();
    }

    private void insertReview(long postId, String score) {
        db.sql("""
                INSERT INTO review_detail (post_id, overall_score, score_bars, pros, cons, quick_specs, spec_table)
                VALUES (:id, CAST(:sc AS numeric), '[]', '[]', '[]', '[]', '[]')
                """)
                .bind("id", postId).bind("sc", score)
                .fetch().rowsUpdated().block();
    }

    @Test
    void reviewCategories_returnsOnlyCategoriesWithPublishedReviews() {
        client.get().uri("/api/reviews/categories")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(
                        CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic())
                .expectBody()
                // car 만 발행 리뷰 보유 → it(ARTICLE·DRAFT 리뷰)·news(글 없음) 제외.
                .jsonPath("$.content.length()").isEqualTo(1)
                .jsonPath("$.content[0].slug").isEqualTo("car")
                .jsonPath("$.content[0].name").isEqualTo("자동차")
                .jsonPath("$.content[0].sortOrder").isEqualTo(1)
                // CategoryDto 재사용 — subTags·layout 기본 [] 포함.
                .jsonPath("$.content[0].subTags").isArray()
                .jsonPath("$.content[0].layout").isArray();
    }

    @Test
    void reviewCategories_emptyWhenNoPublishedReviews() {
        exec("DELETE FROM review_detail");
        exec("DELETE FROM post");

        client.get().uri("/api/reviews/categories")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content").isArray()
                .jsonPath("$.content.length()").isEqualTo(0);
    }
}
