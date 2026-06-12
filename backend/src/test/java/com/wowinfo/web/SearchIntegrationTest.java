package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * GET /api/search 통합테스트 (api-spec §4.6) — q/tag ILIKE·필터·검증·no-store.
 */
class SearchIntegrationTest extends AbstractIntegrationTest {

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
        exec("INSERT INTO tag (id, slug, name) OVERRIDING SYSTEM VALUE VALUES (301,'전기차','전기차')");

        long carId = categoryId("car");

        // 제목에 '테슬라'
        insertPost(31, "tesla-review", carId, "PUBLISHED", "테슬라 모델 Y 시승기", "<p>전기 SUV 리뷰</p>");
        // 본문에만 '아이오닉'(제목엔 없음)
        insertPost(32, "ev-news", carId, "PUBLISHED", "신형 EV 공개", "<p>현대 아이오닉 9 출시</p>");
        // 매칭 안 되는 글
        insertPost(33, "unrelated", carId, "PUBLISHED", "주식 시장 동향", "<p>코스피 상승</p>");
        // DRAFT — 검색 제외
        insertPost(34, "draft-tesla", carId, "DRAFT", "테슬라 비밀 글", "<p>테슬라</p>");

        // LIKE 와일드카드 이스케이프 검증용: 제목에 리터럴 '50%' 포함 글 vs '50'만 포함하는 대조군.
        // q="50%" 검색 시 이스케이프되면 리터럴 매칭(35만), 안 되면 '50' 포함 둘 다 매칭(35,36).
        insertPost(35, "sale-50pct", carId, "PUBLISHED", "여름 50% 할인 행사", "<p>세일</p>");
        insertPost(36, "fifties", carId, "PUBLISHED", "50대를 위한 추천", "<p>대조군</p>");

        // 태그 연결: 31 → 전기차
        exec("INSERT INTO post_tag (post_id, tag_id) VALUES (31,301)");
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, long categoryId, String status, String title, String body) {
        db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, 'ARTICLE', :cat, :status, 'STANDARD', :title, :body,
                        1, 100, '2026-06-01T00:00:00Z', true)
                """)
                .bind("id", id).bind("slug", slug).bind("cat", categoryId)
                .bind("status", status).bind("title", title).bind("body", body)
                .fetch().rowsUpdated().block();
    }

    @Test
    void search_byTitle_noStore() {
        client.get().uri("/api/search?q=테슬라")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1) // DRAFT 제외, PUBLISHED 'tesla-review'만
                .jsonPath("$.content[0].slug").isEqualTo("tesla-review");
    }

    @Test
    void search_byBody() {
        client.get().uri("/api/search?q=아이오닉")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].slug").isEqualTo("ev-news");
    }

    @Test
    void search_byTagOnly() {
        client.get().uri("/api/search?tag=전기차")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].slug").isEqualTo("tesla-review");
    }

    @Test
    void search_qAndTag() {
        client.get().uri("/api/search?q=테슬라&tag=전기차")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1);
    }

    @Test
    void search_noMatch_emptyOk() {
        client.get().uri("/api/search?q=존재하지않는키워드")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(0)
                .jsonPath("$.content.length()").isEqualTo(0);
    }

    @Test
    void search_noQNoTag_422() {
        client.get().uri("/api/search")
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED")
                .jsonPath("$.error.fields.q").exists();
    }

    @Test
    void search_invalidSort_422() {
        client.get().uri("/api/search?q=테슬라&sort=bogus")
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.fields.sort").exists();
    }

    @Test
    void search_sortLatest() {
        client.get().uri("/api/search?q=e&sort=latest") // 'e' 로 광범위 매칭(영문 slug/title 일부)
                .exchange()
                .expectStatus().isOk();
    }

    @Test
    void search_likeWildcard_isEscapedAsLiteral() {
        // q="50%" → '%' 를 리터럴로 취급 → "여름 50% 할인 행사"(sale-50pct)만 매칭(50대 추천은 제외).
        // 이스케이프가 없으면 '%' 가 와일드카드라 "50" 으로 시작하는 두 글이 모두 매칭돼 2건이 된다.
        client.get().uri(b -> b.path("/api/search").queryParam("q", "50%").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].slug").isEqualTo("sale-50pct");
    }

    @Test
    void search_plain50_matchesBoth() {
        // 대조군: q="50"(와일드카드 없음) → 부분일치로 두 글 모두 매칭(일반 검색 정상 동작 확인).
        client.get().uri(b -> b.path("/api/search").queryParam("q", "50").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(2);
    }
}
