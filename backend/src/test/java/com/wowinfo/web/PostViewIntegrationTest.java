package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.service.counting.CountingService;
import com.wowinfo.service.referrer.Referrer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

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
        countingService.increment(31, Referrer.DIRECT);
        countingService.increment(31, Referrer.DIRECT);
        countingService.flush();

        org.junit.jupiter.api.Assertions.assertEquals(102L, viewCount(31)); // 100 + 2
        org.junit.jupiter.api.Assertions.assertEquals(0L, countingService.getBuffered(31)); // 리셋
    }

    // ── M26 유입 수집(§8-A) ────────────────────────────────

    @Test
    @DisplayName("?ref= 로 온 출처가 분류돼 롤업에 함께 기록된다")
    void view_withRefParam_recordsClassifiedSource() {
        client.post()
                .uri(uriBuilder -> uriBuilder.path("/api/posts/{slug}/view")
                        .queryParam("ref", "https://www.google.com/search?q=%ED%85%8C%EC%8A%A4%ED%8A%B8")
                        .build("조회수-글"))
                .exchange()
                .expectStatus().isOk();
        countingService.flush();

        assertEquals(1L, sourceViews(31, "SEARCH"));
        assertEquals(1L, referrerViews("google.com"));
    }

    @Test
    @DisplayName("ref 없으면 (direct) — 직접 방문·북마크")
    void view_withoutRefParam_recordsDirect() {
        client.post().uri("/api/posts/{slug}/view", "조회수-글").exchange().expectStatus().isOk();
        countingService.flush();

        assertEquals(1L, sourceViews(31, "DIRECT"));
        assertEquals(1L, referrerViews("(direct)"));
    }

    /**
     * §8 설계 결함 회귀 가드 — 이 엔드포인트는 글 페이지가 이미 로드된 뒤 호출되므로 브라우저가 싣는
     * {@code Referer} 는 우리 글 URL 이다. 그걸 읽으면 모든 유입이 (internal) 로 뭉개져 데이터가 통째로
     * 쓰레기가 된다. 헤더가 아니라 {@code ?ref=} 를 읽는지 직접 단언한다.
     */
    @Test
    @DisplayName("Referer 헤더는 무시한다 — 헤더를 읽으면 전 유입이 (internal) 로 뭉개진다")
    void view_ignoresRefererHeader_readsRefParamOnly() {
        client.post()
                .uri(uriBuilder -> uriBuilder.path("/api/posts/{slug}/view")
                        .queryParam("ref", "https://clien.net/service/board")
                        .build("조회수-글"))
                // 브라우저가 실제로 보내는 것과 같은 헤더 — 우리 글 URL
                .header("Referer", "https://wow-infos.com/posts/조회수-글")
                .exchange()
                .expectStatus().isOk();
        countingService.flush();

        assertEquals(1L, sourceViews(31, "REFERRAL"), "Referer 헤더를 읽어 분류가 오염됐다");
        assertEquals(1L, referrerViews("clien.net"));
        assertEquals(0L, sourceViews(31, "INTERNAL"));
    }

    @Test
    @DisplayName("위조된 ref 는 분류기가 (direct) 로 떨어뜨린다 — 조회 기록 자체는 성공")
    void view_forgedRef_isNeutralizedButViewStillCounts() {
        client.post()
                .uri(uriBuilder -> uriBuilder.path("/api/posts/{slug}/view")
                        .queryParam("ref", "javascript:alert(1)")
                        .build("조회수-글"))
                .exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.viewCount").isEqualTo(101);
        countingService.flush();

        assertEquals(101L, viewCount(31));
        assertEquals(1L, sourceViews(31, "DIRECT"));
    }

    @Test
    @DisplayName("디바운스된 재호출은 ref 가 있어도 통계에 잡히지 않는다 (C-4 — 조회수와 통계 모수 일치)")
    void view_debounced_doesNotRecordStats() {
        var first = client.post()
                .uri(uriBuilder -> uriBuilder.path("/api/posts/{slug}/view")
                        .queryParam("ref", "https://clien.net/board").build("조회수-글"))
                .exchange().expectStatus().isOk().expectBody().returnResult();
        var cookie = first.getResponseCookies().values().stream()
                .flatMap(java.util.List::stream)
                .filter(c -> c.getName().startsWith("vw_"))
                .findFirst().orElseThrow();

        // 같은 방문자가 다른 출처를 실어 재호출 — 증가가 없으니 통계도 늘면 안 된다.
        client.post()
                .uri(uriBuilder -> uriBuilder.path("/api/posts/{slug}/view")
                        .queryParam("ref", "https://google.com/search").build("조회수-글"))
                .cookie(cookie.getName(), cookie.getValue())
                .exchange().expectStatus().isOk();
        countingService.flush();

        assertEquals(1L, sourceViews(31, "REFERRAL"));
        assertEquals(0L, sourceViews(31, "SEARCH"), "디바운스된 요청이 통계에 잡혔다");
        assertEquals(101L, viewCount(31));
    }

    @Test
    @DisplayName("정합성(M26-D6) — 수집 경로를 거쳐도 두 롤업의 합이 일치한다")
    void view_rollupSumsMatchAcrossCollection() {
        record Case(String slug, String ref) { }
        for (Case c : List.of(
                new Case("조회수-글", "https://google.com/search?q=a"),
                new Case("조회수-글", "https://clien.net/board"),
                new Case("조회수-글", "https://wow-infos.com/posts/other"),
                new Case("조회수-글", ""))) {
            // 디바운스 쿠키를 주지 않으므로 매 요청이 새 방문자로 계산된다.
            client.post()
                    .uri(uriBuilder -> {
                        uriBuilder.path("/api/posts/{slug}/view");
                        if (!c.ref().isEmpty()) {
                            uriBuilder.queryParam("ref", c.ref());
                        }
                        return uriBuilder.build(c.slug());
                    })
                    .exchange().expectStatus().isOk();
        }
        countingService.flush();

        Long srcSum = db.sql("SELECT COALESCE(sum(views),0) FROM post_source_daily")
                .map(row -> row.get(0, Long.class)).one().block();
        Long refSum = db.sql("SELECT COALESCE(sum(views),0) FROM referrer_daily")
                .map(row -> row.get(0, Long.class)).one().block();
        assertEquals(4L, srcSum);
        assertEquals(srcSum, refSum, "두 롤업의 합이 어긋났다 (M26-D6 정합성 붕괴)");
    }

    private long sourceViews(long postId, String source) {
        Long v = db.sql("""
                        SELECT COALESCE(sum(views), 0) FROM post_source_daily
                        WHERE post_id = :id AND source = :src
                        """)
                .bind("id", postId).bind("src", source)
                .map(row -> row.get(0, Long.class)).one().block();
        return v == null ? 0L : v;
    }

    private long referrerViews(String host) {
        Long v = db.sql("SELECT COALESCE(sum(views), 0) FROM referrer_daily WHERE host = :h")
                .bind("h", host).map(row -> row.get(0, Long.class)).one().block();
        return v == null ? 0L : v;
    }

    /**
     * SIGTERM 종료 훅 회귀 방지(X-28, M-4): 종료 경로의 {@link CountingService#flushAll()} 이
     * R2DBC 연결이 살아있을 때 버퍼 잔량을 DB view_count 에 반영하는지 직접 호출로 단언한다.
     * (ApplicationContext close 까지 가지 않아도 잔량 반영 보증이면 충분 — 단일 트랜잭션 정상 경로 검증도 겸한다.)
     */
    @Test
    void flushAll_onShutdown_reflectsRemainingBufferIntoDb() {
        countingService.increment(31, Referrer.DIRECT);
        countingService.increment(31, Referrer.DIRECT);
        countingService.increment(31, Referrer.DIRECT);

        countingService.flushAll(); // 종료 훅이 호출하는 경로

        org.junit.jupiter.api.Assertions.assertEquals(103L, viewCount(31)); // 100 + 3 잔량 반영
        org.junit.jupiter.api.Assertions.assertEquals(0L, countingService.getBuffered(31)); // 잔량 없음
    }
}
