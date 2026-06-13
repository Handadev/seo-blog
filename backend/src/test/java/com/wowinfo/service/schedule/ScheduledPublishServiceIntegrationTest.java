package com.wowinfo.service.schedule;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.service.cache.CacheInvalidationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import reactor.core.publisher.Mono;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 예약 발행 스케줄러 통합테스트 (T6.13) — Testcontainers PostgreSQL.
 * <p>
 * 검증: 발행 시각 도래(과거) DRAFT → PUBLISHED 전환 + 글단위 캐시 무효화 1회, 미래 예약은 미발행, 이미
 * PUBLISHED 는 무효화 미발사(중복 방지), 기동 복구가 밀린 예약 일괄 발행. {@link CacheInvalidationService}
 * 는 외부 HTTP 를 피하기 위해 mock 으로 대체하고 호출만 검증한다.
 */
class ScheduledPublishServiceIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ScheduledPublishService service;

    @Autowired
    DatabaseClient db;

    @MockitoBean
    CacheInvalidationService cacheInvalidationService;

    @BeforeEach
    void seed() {
        when(cacheInvalidationService.onPostMutated(any(), any(), any(), org.mockito.ArgumentMatchers.anyBoolean()))
                .thenReturn(Mono.empty());
        exec("DELETE FROM post_tag");
        exec("DELETE FROM review_detail");
        exec("DELETE FROM post");
    }

    @Test
    void 도래한_예약은_발행되고_글단위_무효화_1회() {
        long carId = categoryId("car");
        // 1분 전으로 예약된 DRAFT — 도래.
        insertScheduled(41, "예약-도래", carId, "DRAFT", "now() - interval '1 minute'");

        Long published = service.publishDue().block();

        assertThat(published).isEqualTo(1L);
        assertThat(status(41)).isEqualTo("PUBLISHED");

        // 글 slug + 카테고리 slug(car) 로 무효화 1회.
        verify(cacheInvalidationService, times(1))
                .onPostMutated(eq("예약-도래"), eq("car"), eq(null), eq(false));
    }

    @Test
    void 미래_예약은_발행되지_않음() {
        long carId = categoryId("car");
        insertScheduled(42, "예약-미래", carId, "DRAFT", "now() + interval '1 hour'");

        Long published = service.publishDue().block();

        assertThat(published).isEqualTo(0L);
        assertThat(status(42)).isEqualTo("DRAFT");
        verify(cacheInvalidationService, never()).onPostMutated(any(), any(), any(), org.mockito.ArgumentMatchers.anyBoolean());
    }

    @Test
    void 이미_PUBLISHED는_재발행되지_않음() {
        long carId = categoryId("car");
        // status 가 이미 PUBLISHED 면 findDue 가 잡지 않는다(조건 status='DRAFT').
        insertScheduled(43, "이미-발행", carId, "PUBLISHED", "now() - interval '5 minute'");

        Long published = service.publishDue().block();

        assertThat(published).isEqualTo(0L);
        verify(cacheInvalidationService, never()).onPostMutated(any(), any(), any(), org.mockito.ArgumentMatchers.anyBoolean());
    }

    @Test
    void 예약발행_전환된_글은_작성자_robots_index를_보존하고_indexable() {
        // 작성자가 indexable(robots_index=true)로 의도한 예약 글(DRAFT, 도래). buildPost 가 DRAFT 라도 작성자
        // robotsIndex 를 보존해 저장하는 정합(worker-content team-fix)을, 스케줄러 쪽에서 검증: markPublished 는
        // status/updated_at 만 갱신하고 robots_index 를 건드리지 않으므로 발행 후에도 true 로 남아 공개·indexable.
        long carId = categoryId("car");
        insertScheduled(46, "예약-indexable", carId, "DRAFT", "now() - interval '1 minute'", true);

        Long published = service.publishDue().block();

        assertThat(published).isEqualTo(1L);
        assertThat(status(46)).isEqualTo("PUBLISHED");
        // 핵심 회귀 가드: 예약발행으로 공개된 글이 noindex 로 서빙되던 실버그가 재발하지 않음.
        assertThat(robotsIndex(46)).isTrue();
    }

    @Test
    void 예약발행_전환은_작성자가_noindex로_의도한_글의_robots도_보존() {
        // 반대 방향도 가드: 작성자가 noindex(false)로 둔 예약 글은 발행돼도 false 유지(스케줄러가 robots 를
        // 강제 true 로 덮어쓰지 않음 — 의도 보존이 양방향임을 증명).
        long carId = categoryId("car");
        insertScheduled(47, "예약-noindex", carId, "DRAFT", "now() - interval '1 minute'", false);

        Long published = service.publishDue().block();

        assertThat(published).isEqualTo(1L);
        assertThat(status(47)).isEqualTo("PUBLISHED");
        assertThat(robotsIndex(47)).isFalse();
    }

    @Test
    void 기동_복구는_밀린_예약을_일괄_발행() {
        long carId = categoryId("car");
        insertScheduled(44, "밀린-1", carId, "DRAFT", "now() - interval '2 hour'");
        insertScheduled(45, "밀린-2", carId, "DRAFT", "now() - interval '30 minute'");

        // 기동 복구는 동일 publishDue 경로 — 직접 호출해 결과 검증(EventListener 는 같은 메서드 위임).
        Long published = service.publishDue().block();

        assertThat(published).isEqualTo(2L);
        assertThat(status(44)).isEqualTo("PUBLISHED");
        assertThat(status(45)).isEqualTo("PUBLISHED");
        verify(cacheInvalidationService, times(2))
                .onPostMutated(any(), eq("car"), eq(null), eq(false));
    }

    // ── helpers ──

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private long categoryId(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :s").bind("s", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }

    private String status(long id) {
        return db.sql("SELECT status FROM post WHERE id = :id").bind("id", id)
                .map(row -> row.get("status", String.class)).one().block();
    }

    private boolean robotsIndex(long id) {
        return db.sql("SELECT robots_index FROM post WHERE id = :id").bind("id", id)
                .map(row -> row.get("robots_index", Boolean.class)).one().block();
    }

    /** published_at 을 SQL 식(now() ± interval)으로 직접 넣어 도래/미래를 표현. robots_index=true 기본. */
    private void insertScheduled(long id, String slug, long categoryId, String statusVal, String publishedAtExpr) {
        insertScheduled(id, slug, categoryId, statusVal, publishedAtExpr, true);
    }

    /** robots_index 를 명시 — 예약발행 전환 시 작성자 의도 robots 보존 검증용. */
    private void insertScheduled(long id, String slug, long categoryId, String statusVal,
                                 String publishedAtExpr, boolean robotsIndex) {
        db.sql("""
                INSERT INTO post (id, slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :slug, 'ARTICLE', :cat, :status, 'STANDARD', :slug, '<p>본문</p>',
                        1, 0, %s, :robots)
                """.formatted(publishedAtExpr))
                .bind("id", id).bind("slug", slug).bind("cat", categoryId).bind("status", statusVal)
                .bind("robots", robotsIndex)
                .fetch().rowsUpdated().block();
    }
}
