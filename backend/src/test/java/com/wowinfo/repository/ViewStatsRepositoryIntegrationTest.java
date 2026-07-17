package com.wowinfo.repository;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.enums.ReferrerSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.r2dbc.core.DatabaseClient;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * {@link PostRepositoryCustom#applyViewStats} 통합테스트 (M26 §6) — 원자성·UPSERT 누적·정합성·삭제 내성.
 * <p>
 * 단위 테스트가 "버퍼가 무엇을 내보내는가"를 본다면, 여기서는 "DB 에 실제로 어떻게 앉는가"를 본다
 * (실 PostgreSQL — ON CONFLICT 문법·FK·트랜잭션 롤백은 모킹으로 검증 불가).
 */
class ViewStatsRepositoryIntegrationTest extends AbstractIntegrationTest {

    private static final LocalDate DAY = LocalDate.of(2026, 7, 17);
    private static final LocalDate NEXT_DAY = LocalDate.of(2026, 7, 18);

    @Autowired
    PostRepository postRepository;

    @Autowired
    DatabaseClient db;

    @BeforeEach
    void seed() {
        exec("DELETE FROM post_source_daily");
        exec("DELETE FROM referrer_daily");
        exec("DELETE FROM post");
        long carId = categoryId("car");
        insertPost(41, "통계-글-1", carId, 100);
        insertPost(42, "통계-글-2", carId, 200);
    }

    // ── UPSERT 누적 정확성 ──────────────────────────────────

    @Test
    @DisplayName("같은 키로 반복 flush 하면 누적 가산된다 (덮어쓰기 아님)")
    void repeatedFlushAccumulatesOnConflict() {
        PostSourceKey src = new PostSourceKey(41, DAY, ReferrerSource.SEARCH);
        ReferrerKey ref = new ReferrerKey(DAY, "google.com", ReferrerSource.SEARCH);

        postRepository.applyViewStats(Map.of(41L, 3L), Map.of(src, 3L), Map.of(ref, 3L)).block();
        postRepository.applyViewStats(Map.of(41L, 2L), Map.of(src, 2L), Map.of(ref, 2L)).block();
        postRepository.applyViewStats(Map.of(41L, 5L), Map.of(src, 5L), Map.of(ref, 5L)).block();

        assertEquals(110L, viewCount(41));                       // 100 + 3 + 2 + 5
        assertEquals(10L, sourceViews(DAY, 41, "SEARCH"));       // 3 + 2 + 5
        assertEquals(10L, referrerViews(DAY, "google.com"));
    }

    @Test
    @DisplayName("키가 다르면 별도 행 — source·day·post 별로 갈린다")
    void distinctKeysProduceDistinctRows() {
        postRepository.applyViewStats(
                Map.of(41L, 3L, 42L, 1L),
                Map.of(new PostSourceKey(41, DAY, ReferrerSource.SEARCH), 2L,
                        new PostSourceKey(41, DAY, ReferrerSource.SOCIAL), 1L,
                        new PostSourceKey(41, NEXT_DAY, ReferrerSource.SEARCH), 1L,
                        new PostSourceKey(42, DAY, ReferrerSource.DIRECT), 1L),
                Map.of(new ReferrerKey(DAY, "google.com", ReferrerSource.SEARCH), 2L,
                        new ReferrerKey(DAY, "x.com", ReferrerSource.SOCIAL), 1L,
                        new ReferrerKey(NEXT_DAY, "google.com", ReferrerSource.SEARCH), 1L,
                        new ReferrerKey(DAY, "(direct)", ReferrerSource.DIRECT), 1L))
                .block();

        assertEquals(2L, sourceViews(DAY, 41, "SEARCH"));
        assertEquals(1L, sourceViews(DAY, 41, "SOCIAL"));
        assertEquals(1L, sourceViews(NEXT_DAY, 41, "SEARCH"));
        assertEquals(1L, sourceViews(DAY, 42, "DIRECT"));
        assertEquals(1L, referrerViews(DAY, "x.com"));
        assertEquals(1L, referrerViews(NEXT_DAY, "google.com"));
        assertEquals(1L, referrerViews(DAY, "(direct)"));
    }

    @Test
    @DisplayName("빈 스냅샷 3종이면 DB 를 건드리지 않고 0")
    void allEmptyIsNoOp() {
        assertEquals(0L, postRepository.applyViewStats(Map.of(), Map.of(), Map.of()).block());
        assertEquals(100L, viewCount(41));
    }

    // ── 정합성 자체 검증(M26-D6) ────────────────────────────

    @Test
    @DisplayName("정합성 — 같은 날 sum(post_source_daily.views) == sum(referrer_daily.views)")
    void rollupSumsMatch() {
        // (internal) 을 버리지 않고 기록하기에 성립하는 불변식(M26-D6). 실제 수집과 같은 모양으로 넣는다.
        postRepository.applyViewStats(
                Map.of(41L, 4L, 42L, 2L),
                Map.of(new PostSourceKey(41, DAY, ReferrerSource.SEARCH), 2L,
                        new PostSourceKey(41, DAY, ReferrerSource.INTERNAL), 2L,
                        new PostSourceKey(42, DAY, ReferrerSource.REFERRAL), 1L,
                        new PostSourceKey(42, DAY, ReferrerSource.DIRECT), 1L),
                Map.of(new ReferrerKey(DAY, "google.com", ReferrerSource.SEARCH), 2L,
                        new ReferrerKey(DAY, "(internal)", ReferrerSource.INTERNAL), 2L,
                        new ReferrerKey(DAY, "clien.net", ReferrerSource.REFERRAL), 1L,
                        new ReferrerKey(DAY, "(direct)", ReferrerSource.DIRECT), 1L))
                .block();

        assertEquals(6L, sumSourceViews(DAY));
        assertEquals(6L, sumReferrerViews(DAY));
        assertEquals(sumSourceViews(DAY), sumReferrerViews(DAY));
    }

    // ── 원자성(H-1) ─────────────────────────────────────────

    @Test
    @DisplayName("원자성 — 중간 실패 시 view_count·롤업이 전부 롤백된다 (부분 커밋 없음)")
    void midFlightFailureRollsBackEverything() {
        // source CHECK 제약을 위반하는 값을 섞어 트랜잭션 중간에 실패시킨다. 앞선 문장(view_count UPDATE,
        // 정상 롤업 INSERT)이 이미 실행된 뒤라, 트랜잭션이 없으면 그것들만 커밋돼 남는다(=이중 카운트의 씨앗).
        Map<PostSourceKey, Long> poisoned = new java.util.LinkedHashMap<>();
        poisoned.put(new PostSourceKey(41, DAY, ReferrerSource.SEARCH), 3L);

        assertThrows(RuntimeException.class, () ->
                postRepository.applyViewStats(
                                Map.of(41L, 3L),
                                poisoned,
                                Map.of(new ReferrerKey(DAY, "a".repeat(200), ReferrerSource.REFERRAL), 3L))
                        .block());

        // 전부 롤백 — 조회수도, 롤업도 남지 않아야 한다.
        assertEquals(100L, viewCount(41), "실패한 트랜잭션의 view_count 가 커밋됐다 → 재시도 시 이중 카운트");
        assertEquals(0L, sumSourceViews(DAY), "실패한 트랜잭션의 post_source_daily 가 커밋됐다");
        assertEquals(0L, sumReferrerViews(DAY));
    }

    @Test
    @DisplayName("실패 후 재시도가 정확히 한 번만 반영된다 (flush 의 미차감 재시도와 결합된 최종 성질)")
    void retryAfterFailureAppliesExactlyOnce() {
        assertThrows(RuntimeException.class, () ->
                postRepository.applyViewStats(
                                Map.of(41L, 3L),
                                Map.of(new PostSourceKey(41, DAY, ReferrerSource.SEARCH), 3L),
                                Map.of(new ReferrerKey(DAY, "a".repeat(200), ReferrerSource.REFERRAL), 3L))
                        .block());

        // 버퍼는 미차감이므로 다음 주기에 같은 양이 다시 온다(이번엔 정상 데이터).
        postRepository.applyViewStats(
                        Map.of(41L, 3L),
                        Map.of(new PostSourceKey(41, DAY, ReferrerSource.SEARCH), 3L),
                        Map.of(new ReferrerKey(DAY, "clien.net", ReferrerSource.REFERRAL), 3L))
                .block();

        assertEquals(103L, viewCount(41)); // 100 + 3 (두 번이 아니라 한 번)
        assertEquals(3L, sumSourceViews(DAY));
    }

    // ── 삭제된 글 내성 ──────────────────────────────────────

    @Test
    @DisplayName("increment 후 삭제된 글의 delta 는 조용히 버려진다 (FK 위반으로 플러시가 영구 정지하면 안 됨)")
    void deletedPostDeltaIsDroppedNotPoisoning() {
        exec("DELETE FROM post WHERE id = 42");

        // 살아있는 글과 삭제된 글이 한 스냅샷에 섞인 상황 — 삭제분 때문에 전체가 실패하면 안 된다.
        postRepository.applyViewStats(
                        Map.of(41L, 2L, 42L, 5L),
                        Map.of(new PostSourceKey(41, DAY, ReferrerSource.SEARCH), 2L,
                                new PostSourceKey(42, DAY, ReferrerSource.SEARCH), 5L),
                        Map.of(new ReferrerKey(DAY, "google.com", ReferrerSource.SEARCH), 7L))
                .block();

        assertEquals(102L, viewCount(41), "살아있는 글의 조회수가 삭제된 글 때문에 유실됐다");
        assertEquals(2L, sourceViews(DAY, 41, "SEARCH"));
        assertEquals(0L, countSourceRows(42), "삭제된 글의 롤업 행이 생겼다 (FK 위반이 나지 않은 게 이상)");
        // referrer_daily 는 post FK 가 없어 사이트 전체 집계로 그대로 남는다(설계상 post_id 없음).
        assertEquals(7L, referrerViews(DAY, "google.com"));
    }

    @Test
    @DisplayName("글 삭제 시 post_source_daily 는 CASCADE 로 함께 사라진다 (M26-D7)")
    void postDeleteCascadesRollup() {
        postRepository.applyViewStats(
                        Map.of(41L, 1L),
                        Map.of(new PostSourceKey(41, DAY, ReferrerSource.SEARCH), 1L),
                        Map.of(new ReferrerKey(DAY, "google.com", ReferrerSource.SEARCH), 1L))
                .block();
        assertEquals(1L, countSourceRows(41));

        exec("DELETE FROM post WHERE id = 41");

        assertEquals(0L, countSourceRows(41));
        // referrer_daily 는 사이트 전체 집계라 글 삭제와 무관하게 남는다.
        assertEquals(1L, referrerViews(DAY, "google.com"));
    }

    // ── findReferrerHosts (부팅 복원, M26-D5) ───────────────

    @Test
    @DisplayName("당일 REFERRAL 호스트만 복원 대상 — 검색·SNS 행과 (other) 는 제외")
    void findReferrerHostsReturnsOnlyTodaysReferralHosts() {
        postRepository.applyViewStats(Map.of(), Map.of(), Map.of(
                        new ReferrerKey(DAY, "clien.net", ReferrerSource.REFERRAL), 1L,
                        new ReferrerKey(DAY, "dcinside.com", ReferrerSource.REFERRAL), 1L,
                        new ReferrerKey(DAY, "(other)", ReferrerSource.REFERRAL), 1L,
                        new ReferrerKey(DAY, "google.com", ReferrerSource.SEARCH), 1L,
                        new ReferrerKey(DAY, "(direct)", ReferrerSource.DIRECT), 1L,
                        new ReferrerKey(NEXT_DAY, "other-day.com", ReferrerSource.REFERRAL), 1L))
                .block();

        List<String> hosts = postRepository.findReferrerHosts(DAY).collectList().block();

        assertEquals(2, hosts.size(), "복원 대상이 정확히 REFERRAL 실호스트 2건이 아니다: " + hosts);
        assertTrue(hosts.containsAll(List.of("clien.net", "dcinside.com")));
    }

    @Test
    @DisplayName("기록이 없는 날은 빈 목록 (부팅 복원 no-op)")
    void findReferrerHostsEmptyDay() {
        assertTrue(postRepository.findReferrerHosts(DAY).collectList().block().isEmpty());
    }

    // ── 헬퍼 ────────────────────────────────────────────────

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private void insertPost(long id, String slug, long categoryId, long viewCount) {
        db.sql("""
                        INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                          author_id, view_count, published_at, robots_index)
                        OVERRIDING SYSTEM VALUE
                        VALUES (:id, :slug, 'ARTICLE', :cat, 'PUBLISHED', 'STANDARD', :slug, '<p>본문</p>',
                                1, :vc, CAST('2026-06-10T01:00:00Z' AS timestamptz), true)
                        """)
                .bind("id", id).bind("slug", slug).bind("cat", categoryId).bind("vc", viewCount)
                .fetch().rowsUpdated().block();
    }

    private long viewCount(long id) {
        return db.sql("SELECT view_count FROM post WHERE id = :id").bind("id", id)
                .map(row -> row.get("view_count", Long.class)).one().block();
    }

    private long sourceViews(LocalDate day, long postId, String source) {
        Long v = db.sql("""
                        SELECT COALESCE(sum(views), 0) FROM post_source_daily
                        WHERE day = :day AND post_id = :id AND source = :src
                        """)
                .bind("day", day).bind("id", postId).bind("src", source)
                .map(row -> row.get(0, Long.class)).one().block();
        return v == null ? 0L : v;
    }

    private long referrerViews(LocalDate day, String host) {
        Long v = db.sql("SELECT COALESCE(sum(views), 0) FROM referrer_daily WHERE day = :day AND host = :h")
                .bind("day", day).bind("h", host)
                .map(row -> row.get(0, Long.class)).one().block();
        return v == null ? 0L : v;
    }

    private long sumSourceViews(LocalDate day) {
        Long v = db.sql("SELECT COALESCE(sum(views), 0) FROM post_source_daily WHERE day = :day")
                .bind("day", day).map(row -> row.get(0, Long.class)).one().block();
        return v == null ? 0L : v;
    }

    private long sumReferrerViews(LocalDate day) {
        Long v = db.sql("SELECT COALESCE(sum(views), 0) FROM referrer_daily WHERE day = :day")
                .bind("day", day).map(row -> row.get(0, Long.class)).one().block();
        return v == null ? 0L : v;
    }

    private long countSourceRows(long postId) {
        Long v = db.sql("SELECT count(*) FROM post_source_daily WHERE post_id = :id")
                .bind("id", postId).map(row -> row.get(0, Long.class)).one().block();
        return v == null ? 0L : v;
    }
}
