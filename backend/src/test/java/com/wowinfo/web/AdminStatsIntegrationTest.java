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

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockAuthentication;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.springSecurity;

/**
 * 조회수 통계 조회 API 통합테스트(M26 T26.6, design-brief-m26-stats.md §1).
 * <p>
 * post_source_daily·referrer_daily 에 롤업 값을 직접 INSERT 해 API 응답의 형태·계산값(deltaPct·searchShare·
 * share·0-채움 시계열)을 검증한다. 인가(SUPER_ADMIN 전용)·granularity 화이트리스트·기간 가드·빈 데이터 200도 커버.
 * post_source_daily/referrer_daily 정리는 {@link AbstractIntegrationTest#restoreSeedState()} 가 담당한다.
 */
class AdminStatsIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void setup() {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity())
                .configureClient()
                .build();
    }

    private WebTestClient superAdmin() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.SUPER_ADMIN);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")));
        return client.mutateWith(mockAuthentication(auth));
    }

    private WebTestClient editor() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.EDITOR);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_EDITOR")));
        return client.mutateWith(mockAuthentication(auth));
    }

    // ── 테스트 데이터 헬퍼 ──

    private long insertPost(String slug, String title, String categorySlug, long viewCount,
                            OffsetDateTime publishedAt) {
        long catId = db.sql("SELECT id FROM category WHERE slug = :slug")
                .bind("slug", categorySlug)
                .map(row -> row.get("id", Long.class)).one().block();
        db.sql("""
                INSERT INTO post (slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                VALUES (:slug, 'ARTICLE', :cat, 'PUBLISHED', 'STANDARD', :title, '',
                        1, :viewCount, :pub, true)
                """)
                .bind("slug", slug).bind("cat", catId).bind("title", title)
                .bind("viewCount", viewCount).bind("pub", publishedAt)
                .fetch().rowsUpdated().block();
        return db.sql("SELECT id FROM post WHERE slug = :slug")
                .bind("slug", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPostSourceDaily(LocalDate day, long postId, String source, long views) {
        db.sql("INSERT INTO post_source_daily (day, post_id, source, views) "
                        + "VALUES (:day, :postId, :source, :views)")
                .bind("day", day).bind("postId", postId).bind("source", source).bind("views", views)
                .fetch().rowsUpdated().block();
    }

    private void insertReferrerDaily(LocalDate day, String host, String source, long views) {
        db.sql("INSERT INTO referrer_daily (day, host, source, views) VALUES (:day, :host, :source, :views)")
                .bind("day", day).bind("host", host).bind("source", source).bind("views", views)
                .fetch().rowsUpdated().block();
    }

    // ── §1.1 summary ──

    @Test
    void summary_computesViewsDeltaAndSearchShare() {
        long postId = insertPost("s1", "요약 테스트 글", "car", 5000,
                OffsetDateTime.parse("2026-05-01T00:00:00Z"));

        // 현재 기간(07-01~07-05): SEARCH 150 + DIRECT 30 = 180.
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), postId, "SEARCH", 100);
        insertPostSourceDaily(LocalDate.of(2026, 7, 2), postId, "SEARCH", 50);
        insertPostSourceDaily(LocalDate.of(2026, 7, 3), postId, "DIRECT", 30);
        // 직전 동일 길이 기간(06-26~06-30): 90. statsSince 최솟값이 됨.
        insertPostSourceDaily(LocalDate.of(2026, 6, 27), postId, "SOCIAL", 90);

        superAdmin().get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-05").build())
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.views").isEqualTo(180)
                .jsonPath("$.prevViews").isEqualTo(90)
                .jsonPath("$.deltaPct").isEqualTo(100.0)
                .jsonPath("$.dailyAvg").isEqualTo(36)
                .jsonPath("$.searchShare").isEqualTo(83.33)
                .jsonPath("$.totalViewsAllTime").isEqualTo(5000)
                .jsonPath("$.statsSince").isEqualTo("2026-06-27");
    }

    @Test
    void summary_prevViewsZero_deltaPctNull() {
        long postId = insertPost("s2", "글", "car", 0, OffsetDateTime.parse("2026-05-01T00:00:00Z"));
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), postId, "SEARCH", 10);

        superAdmin().get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.views").isEqualTo(10)
                .jsonPath("$.prevViews").isEqualTo(0)
                .jsonPath("$.deltaPct").doesNotExist(); // null → 필드 생략(Jackson 기본)
    }

    @Test
    void summary_emptyPeriod_zeroNotError() {
        superAdmin().get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2026-01-01").queryParam("to", "2026-01-07").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.views").isEqualTo(0)
                .jsonPath("$.prevViews").isEqualTo(0)
                .jsonPath("$.deltaPct").isEqualTo(0.0)
                .jsonPath("$.searchShare").isEqualTo(0.0)
                .jsonPath("$.statsSince").doesNotExist();
    }

    // ── §1.2 timeseries ──

    @Test
    void timeseries_day_zeroFillsMissingBucket() {
        long postId = insertPost("t1", "글", "car", 0, OffsetDateTime.parse("2026-05-01T00:00:00Z"));
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), postId, "SEARCH", 10);
        insertPostSourceDaily(LocalDate.of(2026, 7, 3), postId, "SEARCH", 5);
        // 07-02 는 데이터 없음 → 0 으로 채워져야 함.

        superAdmin().get().uri(b -> b.path("/api/admin/stats/timeseries")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-03")
                        .queryParam("granularity", "day").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.granularity").isEqualTo("day")
                .jsonPath("$.buckets.length()").isEqualTo(3)
                .jsonPath("$.buckets[0].bucket").isEqualTo("2026-07-01")
                .jsonPath("$.buckets[0].views").isEqualTo(10)
                .jsonPath("$.buckets[1].bucket").isEqualTo("2026-07-02")
                .jsonPath("$.buckets[1].views").isEqualTo(0)
                .jsonPath("$.buckets[2].views").isEqualTo(5);
    }

    @Test
    void timeseries_invalidGranularity_rejectedAndTableIntact() {
        superAdmin().get().uri(b -> b.path("/api/admin/stats/timeseries")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-03")
                        .queryParam("granularity", "epoch").build())
                .exchange()
                .expectStatus().isEqualTo(422);

        superAdmin().get().uri(b -> b.path("/api/admin/stats/timeseries")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-03")
                        .queryParam("granularity", "day'; DROP TABLE post_source_daily; --").build())
                .exchange()
                .expectStatus().isEqualTo(422);

        // 인젝션 시도 후에도 정상 조회 가능 — 테이블이 살아있음을 간접 확인.
        superAdmin().get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-03").build())
                .exchange()
                .expectStatus().isOk();
    }

    // ── §1.3 posts ranking ──

    @Test
    void posts_rankingSortAndSourcesBreakdown() {
        long p1 = insertPost("rank-a", "A글", "car", 0, OffsetDateTime.parse("2026-06-01T00:00:00Z"));
        long p2 = insertPost("rank-b", "B글", "it", 0, OffsetDateTime.parse("2026-06-15T00:00:00Z"));
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), p1, "SEARCH", 200);
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), p1, "DIRECT", 50);
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), p2, "SOCIAL", 30);

        superAdmin().get().uri(b -> b.path("/api/admin/stats/posts")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01")
                        .queryParam("page", "0").queryParam("size", "20").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.page").isEqualTo(0)
                .jsonPath("$.size").isEqualTo(20)
                .jsonPath("$.total").isEqualTo(2)
                .jsonPath("$.items.length()").isEqualTo(2)
                // 기본 정렬 views DESC → A(250) 먼저.
                .jsonPath("$.items[0].postId").isEqualTo((int) p1)
                .jsonPath("$.items[0].views").isEqualTo(250)
                .jsonPath("$.items[0].categoryName").isEqualTo("자동차")
                .jsonPath("$.items[0].share").isEqualTo(89.29)
                .jsonPath("$.items[0].sources.SEARCH").isEqualTo(200)
                .jsonPath("$.items[0].sources.DIRECT").isEqualTo(50)
                .jsonPath("$.items[0].sources.SOCIAL").isEqualTo(0)
                .jsonPath("$.items[1].postId").isEqualTo((int) p2)
                .jsonPath("$.items[1].views").isEqualTo(30);
    }

    @Test
    void posts_sortByTitleAndRecent() {
        long p1 = insertPost("sort-z", "Z글", "car", 0, OffsetDateTime.parse("2026-06-01T00:00:00Z"));
        long p2 = insertPost("sort-a", "A글", "car", 0, OffsetDateTime.parse("2026-06-20T00:00:00Z"));
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), p1, "SEARCH", 10);
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), p2, "SEARCH", 10);

        superAdmin().get().uri(b -> b.path("/api/admin/stats/posts")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01")
                        .queryParam("sort", "title").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.items[0].postId").isEqualTo((int) p2) // "A글" 이 사전순 먼저
                .jsonPath("$.items[1].postId").isEqualTo((int) p1);

        superAdmin().get().uri(b -> b.path("/api/admin/stats/posts")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01")
                        .queryParam("sort", "recent").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.items[0].postId").isEqualTo((int) p2); // 06-20 발행이 06-01 보다 최신
    }

    @Test
    void posts_emptyPeriod_returns200EmptyList() {
        superAdmin().get().uri(b -> b.path("/api/admin/stats/posts")
                        .queryParam("from", "2026-01-01").queryParam("to", "2026-01-07").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.total").isEqualTo(0)
                .jsonPath("$.items").isArray()
                .jsonPath("$.items.length()").isEqualTo(0);
    }

    // ── §1.4 개별 글 ──

    @Test
    void postDetail_returnsMetaBucketsAndSources() {
        long postId = insertPost("detail-1", "상세 글", "it", 999,
                OffsetDateTime.parse("2026-05-02T09:00:00Z"));
        insertPostSourceDaily(LocalDate.of(2026, 7, 1), postId, "SEARCH", 120);
        insertPostSourceDaily(LocalDate.of(2026, 7, 2), postId, "SOCIAL", 40);

        superAdmin().get().uri(b -> b.path("/api/admin/stats/posts/" + postId)
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-02")
                        .queryParam("granularity", "day").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.postId").isEqualTo((int) postId)
                .jsonPath("$.title").isEqualTo("상세 글")
                .jsonPath("$.categoryName").isEqualTo("IT·테크")
                .jsonPath("$.totalViewsAllTime").isEqualTo(999)
                .jsonPath("$.views").isEqualTo(160)
                .jsonPath("$.buckets.length()").isEqualTo(2)
                .jsonPath("$.sources.SEARCH").isEqualTo(120)
                .jsonPath("$.sources.SOCIAL").isEqualTo(40);
    }

    @Test
    void postDetail_notFound_404() {
        superAdmin().get().uri(b -> b.path("/api/admin/stats/posts/999999")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-02").build())
                .exchange()
                .expectStatus().isNotFound();
    }

    // ── §1.5 유입 사이트 ──

    @Test
    void referrers_includeInternalToggle() {
        insertReferrerDaily(LocalDate.of(2026, 7, 1), "search.naver.com", "SEARCH", 100);
        insertReferrerDaily(LocalDate.of(2026, 7, 1), "(direct)", "DIRECT", 50);
        insertReferrerDaily(LocalDate.of(2026, 7, 1), "(internal)", "INTERNAL", 30);

        // 기본(includeInternal=false) — INTERNAL 제외.
        superAdmin().get().uri(b -> b.path("/api/admin/stats/referrers")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.sources.INTERNAL").doesNotExist()
                .jsonPath("$.sources.SEARCH").isEqualTo(100)
                .jsonPath("$.hosts.length()").isEqualTo(2)
                .jsonPath("$.hosts[0].host").isEqualTo("search.naver.com")
                .jsonPath("$.hosts[0].share").isEqualTo(66.67);

        // includeInternal=true — 전부 포함, 합이 180 이 되어 share 재계산.
        superAdmin().get().uri(b -> b.path("/api/admin/stats/referrers")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01")
                        .queryParam("includeInternal", "true").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.sources.INTERNAL").isEqualTo(30)
                .jsonPath("$.hosts.length()").isEqualTo(3);
    }

    @Test
    void referrers_emptyPeriod_returns200EmptyNotError() {
        superAdmin().get().uri(b -> b.path("/api/admin/stats/referrers")
                        .queryParam("from", "2026-01-01").queryParam("to", "2026-01-07").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.hosts").isArray()
                .jsonPath("$.hosts.length()").isEqualTo(0);
    }

    // ── 기간 가드 ──

    @Test
    void rangeReversed_rejected() {
        superAdmin().get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2026-07-10").queryParam("to", "2026-07-01").build())
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    @Test
    void rangeExceeds730Days_rejected() {
        superAdmin().get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2020-01-01").queryParam("to", "2026-12-31").build())
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    // ── 인가: SUPER_ADMIN 전용 (403/401 매트릭스) ──

    @Test
    void editor_forbidden_onAllEndpoints() {
        editor().get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange().expectStatus().isForbidden();
        editor().get().uri(b -> b.path("/api/admin/stats/timeseries")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange().expectStatus().isForbidden();
        editor().get().uri(b -> b.path("/api/admin/stats/posts")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange().expectStatus().isForbidden();
        editor().get().uri(b -> b.path("/api/admin/stats/posts/1")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange().expectStatus().isForbidden();
        editor().get().uri(b -> b.path("/api/admin/stats/referrers")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange().expectStatus().isForbidden();
    }

    @Test
    void unauthenticated_unauthorized() {
        client.get().uri(b -> b.path("/api/admin/stats/summary")
                        .queryParam("from", "2026-07-01").queryParam("to", "2026-07-01").build())
                .exchange().expectStatus().isUnauthorized();
    }
}
