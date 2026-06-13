package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * GET /api/posts 목록 통합테스트 (api-spec §4.1) — Testcontainers PostgreSQL.
 * <p>
 * 테스트 프로파일은 db/migration(V1/V2)만 적재(dev 더미 V100 제외)하므로, 글/태그 데이터는 각
 * 테스트에서 직접 INSERT 한다(admin_user id=1, category car/it/news 는 V2 시드 존재).
 */
class PostListIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void seed() {
        // 컨텍스트 바인딩 WebTestClient — 실제 서버 포트 없이 WebFilter/보안 체인까지 적용.
        client = WebTestClient.bindToApplicationContext(context).build();

        // 멱등 클린업 후 픽스처 적재.
        exec("DELETE FROM post_tag");
        exec("DELETE FROM review_detail");
        exec("DELETE FROM post");
        exec("DELETE FROM tag");

        // 태그
        exec("INSERT INTO tag (id, slug, name) OVERRIDING SYSTEM VALUE VALUES (101,'전기차','전기차'),(102,'시승기','시승기')");

        long carId = categoryId("car");
        long itId = categoryId("it");

        // PUBLISHED ARTICLE (car) — 과거 발행
        insertPost(1, "car-article-1", "ARTICLE", carId, "PUBLISHED",
                "아이오닉 9 공개", 1820, "2026-06-10T01:00:00Z");
        // PUBLISHED ARTICLE (it) — 더 최신, 조회수 높음
        insertPost(2, "it-article-1", "ARTICLE", itId, "PUBLISHED",
                "갤럭시 신제품", 5000, "2026-06-12T01:00:00Z");
        // PUBLISHED REVIEW (car) — 별점 4.5
        insertPost(3, "car-review-1", "REVIEW", carId, "PUBLISHED",
                "모델Y 시승기", 3000, "2026-06-08T02:00:00Z");
        insertReview(3, "4.5");
        // PUBLISHED REVIEW (car) — 별점 3.0 (rating 정렬 검증용)
        insertPost(4, "car-review-2", "REVIEW", carId, "PUBLISHED",
                "EV6 시승기", 100, "2026-06-09T02:00:00Z");
        insertReview(4, "3.0");
        // DRAFT — 제외돼야 함
        insertPost(5, "draft-1", "ARTICLE", carId, "DRAFT",
                "임시저장 글", 9999, "2026-06-01T01:00:00Z");
        // 예약(PUBLISHED 아님이 아니라, status DRAFT + 미래) — 제외. 명세상 예약은 status=DRAFT 유지.
        insertPost(6, "scheduled-1", "ARTICLE", carId, "DRAFT",
                "예약 글", 0, "2099-01-01T00:00:00Z");

        // 태그 연결: post 3(car-review-1) → 전기차, 시승기
        exec("INSERT INTO post_tag (post_id, tag_id) VALUES (3,101),(3,102)");
        // post 1 → 전기차
        exec("INSERT INTO post_tag (post_id, tag_id) VALUES (1,101)");
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, String type, long categoryId, String status,
                            String title, long viewCount, String publishedAt) {
        db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, :type, :cat, :status, 'STANDARD', :title, '<p>x</p>',
                        1, :vc, CAST(:pub AS timestamptz), true)
                """)
                .bind("id", id).bind("slug", slug).bind("type", type).bind("cat", categoryId)
                .bind("status", status).bind("title", title).bind("vc", viewCount).bind("pub", publishedAt)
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
    void list_excludesDraftAndScheduled_defaultLatest() {
        client.get().uri("/api/posts")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofSeconds(60)).cachePublic())
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(4)   // PUBLISHED 4건만(DRAFT·예약 제외)
                .jsonPath("$.content.length()").isEqualTo(4)
                .jsonPath("$.content[0].slug").isEqualTo("it-article-1") // latest = 2026-06-12
                .jsonPath("$.content[0].category.slug").isEqualTo("it")
                .jsonPath("$.page").isEqualTo(0)
                .jsonPath("$.size").isEqualTo(20);
    }

    @Test
    void list_filterByCategory() {
        client.get().uri("/api/posts?category=car")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(3); // car: article1, review1, review2
    }

    @Test
    void list_filterByType_review_hasOverallScore() {
        client.get().uri("/api/posts?type=REVIEW")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(2)
                .jsonPath("$.content[0].overallScore").exists();
    }

    @Test
    void list_filterByTag() {
        client.get().uri("/api/posts?tag=시승기")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].slug").isEqualTo("car-review-1");
    }

    @Test
    void list_sortPopular() {
        client.get().uri("/api/posts?sort=popular")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content[0].slug").isEqualTo("it-article-1"); // viewCount 5000 최상위
    }

    @Test
    void list_sortRating_requiresReviewType_422() {
        client.get().uri("/api/posts?sort=rating")
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED")
                .jsonPath("$.error.fields.sort").exists();
    }

    @Test
    void list_sortRating_withReviewType_ordersByScoreDesc() {
        client.get().uri("/api/posts?sort=rating&type=REVIEW")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content[0].slug").isEqualTo("car-review-1") // 4.5 > 3.0
                .jsonPath("$.content[1].slug").isEqualTo("car-review-2");
    }

    @Test
    void list_invalidSort_422() {
        client.get().uri("/api/posts?sort=bogus")
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void list_invalidType_422() {
        client.get().uri("/api/posts?type=BOGUS")
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.fields.type").exists();
    }

    @Test
    void list_unknownCategory_emptyList200() {
        client.get().uri("/api/posts?category=nonexistent")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(0)
                .jsonPath("$.content.length()").isEqualTo(0);
    }

    @Test
    void list_unknownTag_emptyList200() {
        client.get().uri("/api/posts?tag=없는태그")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(0);
    }
}
