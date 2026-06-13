package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.service.counting.CountingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * POST /api/posts/{slug}/view 조회수 기록 통합테스트 (api-spec §4.3) — Testcontainers PostgreSQL.
 * <p>
 * 검증: 성공 시 표시값(DB+버퍼) 즉시 +1·디바운스 쿠키 부여·no-store, 미존재/DRAFT 404, 디바운스 재호출은
 * 증가 없음, 플러시(flush) 후 DB view_count 반영. 픽스처는 테스트 내 직접 INSERT(@AfterEach 시드 복원).
 * 버퍼는 앱 싱글톤이라 각 테스트 시작 시 {@link CountingService#flush()} 로 비워 누수를 막는다.
 */
class PostViewIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    @Autowired
    CountingService countingService;

    WebTestClient client;

    @BeforeEach
    void seed() {
        client = WebTestClient.bindToApplicationContext(context).build();

        // 이전 테스트의 post 를 먼저 지운 뒤 공유 버퍼(앱 싱글톤) 잔량을 비운다 — 차감 UPDATE 가 이미 삭제된
        // 행(또는 직후 재삽입될 id)을 건드리지 않도록 DELETE → flush 순서를 보장한다.
        exec("DELETE FROM post_tag");
        exec("DELETE FROM review_detail");
        exec("DELETE FROM post");
        countingService.flush();

        long carId = categoryId("car");
        insertPost(31, "조회수-글", "ARTICLE", carId, "PUBLISHED", "조회수 글", "2026-06-10T01:00:00Z", 100);
        insertPost(32, "초안-글", "ARTICLE", carId, "DRAFT", "초안 글", null, 0);
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private long viewCount(long id) {
        return db.sql("SELECT view_count FROM post WHERE id = :id").bind("id", id)
                .map(row -> row.get("view_count", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, String type, long categoryId, String status,
                            String title, String publishedAt, long viewCount) {
        var spec = db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, :type, :cat, :status, 'STANDARD', :title, '<p>본문</p>',
                        1, :vc, CAST(:pub AS timestamptz), true)
                """)
                .bind("id", id).bind("slug", slug).bind("type", type).bind("cat", categoryId)
                .bind("status", status).bind("title", title).bind("vc", viewCount);
        spec = (publishedAt == null)
                ? spec.bindNull("pub", String.class)
                : spec.bind("pub", publishedAt);
        spec.fetch().rowsUpdated().block();
    }

    @Test
    void view_increments_returnsDisplayValue_noStore_andSetsCookie() {
        client.post().uri("/api/posts/{slug}/view", "조회수-글")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectHeader().exists("Set-Cookie")
                .expectBody()
                .jsonPath("$.slug").isEqualTo("조회수-글")
                .jsonPath("$.viewCount").isEqualTo(101); // DB 100 + 버퍼 +1 즉시 반영
    }

    @Test
    void view_unknownSlug_returns404() {
        client.post().uri("/api/posts/{slug}/view", "없는-글")
                .exchange()
                .expectStatus().isNotFound()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("POST_NOT_FOUND");
    }

    @Test
    void view_draft_returns404() {
        client.post().uri("/api/posts/{slug}/view", "초안-글")
                .exchange()
                .expectStatus().isNotFound()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("POST_NOT_FOUND");
    }

    @Test
    void view_debounce_sameVisitor_doesNotIncrementAgain() {
        // 1차 호출 → 디바운스 쿠키 획득
        var first = client.post().uri("/api/posts/{slug}/view", "조회수-글")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.viewCount").isEqualTo(101)
                .returnResult();
        var cookie = first.getResponseCookies().values().stream()
                .flatMap(java.util.List::stream)
                .filter(c -> c.getName().startsWith("vw_"))
                .findFirst()
                .orElseThrow(() -> new AssertionError("디바운스 쿠키(vw_*)가 응답에 없습니다."));

        // 2차 호출(같은 디바운스 쿠키 동반) → 증가 없이 동일 표시값, 새 Set-Cookie 없음
        client.post().uri("/api/posts/{slug}/view", "조회수-글")
                .cookie(cookie.getName(), cookie.getValue())
                .exchange()
                .expectStatus().isOk()
                .expectHeader().doesNotExist("Set-Cookie")
                .expectBody()
                .jsonPath("$.viewCount").isEqualTo(101); // 여전히 101 (재증가 없음)
    }

    @Test
    void flush_reflectsBufferIntoDb_andResetsBuffer() {
        // 서로 다른 방문자처럼 두 번 증가시키려면 디바운스 우회 — 버퍼를 직접 올린다(서비스 단위 동작 검증).
        countingService.increment(31);
        countingService.increment(31);
        countingService.flush();

        org.junit.jupiter.api.Assertions.assertEquals(102L, viewCount(31)); // 100 + 2
        org.junit.jupiter.api.Assertions.assertEquals(0L, countingService.getBuffered(31)); // 리셋
    }

    /**
     * SIGTERM 종료 훅 회귀 방지(X-28, M-4): 종료 경로의 {@link CountingService#flushAll()} 이
     * R2DBC 연결이 살아있을 때 버퍼 잔량을 DB view_count 에 반영하는지 직접 호출로 단언한다.
     * (ApplicationContext close 까지 가지 않아도 잔량 반영 보증이면 충분 — 단일 트랜잭션 정상 경로 검증도 겸한다.)
     */
    @Test
    void flushAll_onShutdown_reflectsRemainingBufferIntoDb() {
        countingService.increment(31);
        countingService.increment(31);
        countingService.increment(31);

        countingService.flushAll(); // 종료 훅이 호출하는 경로

        org.junit.jupiter.api.Assertions.assertEquals(103L, viewCount(31)); // 100 + 3 잔량 반영
        org.junit.jupiter.api.Assertions.assertEquals(0L, countingService.getBuffered(31)); // 잔량 없음
    }
}
