package com.wowinfo.repository;

import com.wowinfo.domain.enums.ReferrerSource;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Map;

/**
 * 조회수 통계 조회(M26 T26.6) — {@code post_source_daily}·{@code referrer_daily} 롤업 집계 전용.
 * <p>
 * PostRepository 와 별도 신규 리포지토리(파일 소유 분리 — 수집/저장 레인은 PostRepositoryImpl 을 소유).
 * 엔티티 매핑 없이 {@link org.springframework.r2dbc.core.DatabaseClient} 로 집계 SQL만 실행한다.
 * {@code granularity}(day/week/month)는 호출부(StatsService)가 화이트리스트로 검증·매핑한 값만 전달한다
 * (design-m26-view-stats.md §4.6 — date_trunc 에 사용자 입력을 그대로 바인딩하지 않는다).
 */
public interface StatsRepository {

    /** 시계열 한 점. */
    record Bucket(LocalDate bucket, long views) {
    }

    /** 글별 랭킹 한 행(소스 5종 분해 포함). */
    record PostRankRow(long postId, String title, String slug, String categoryName, long views,
                       long search, long social, long referral, long direct, long internal) {
    }

    /** 글 메타(개별 글 통계 헤더용). */
    record PostMeta(long postId, String title, String slug, String categoryName,
                    OffsetDateTime publishedAt, long totalViewsAllTime) {
    }

    /** 유입 호스트 한 행. */
    record HostRow(String host, ReferrerSource source, long views) {
    }

    /** 기간 내 총 조회수(post_source_daily 합산). */
    Mono<Long> sumViews(LocalDate from, LocalDate to);

    /** 기간 내 source 별 조회수(5종 전부 0 기본값 포함, post_source_daily 기준). */
    Mono<Map<ReferrerSource, Long>> sourceBreakdown(LocalDate from, LocalDate to);

    /** 글별 기간 내 source 분해(post_id 스코프, 5종 전부 0 기본값 포함). */
    Mono<Map<ReferrerSource, Long>> sourceBreakdownForPost(long postId, LocalDate from, LocalDate to);

    /** 전체 누적 조회수(post.view_count 합, C-1 — 일별 통계와 별도). */
    Mono<Long> sumAllTimeViews();

    /** 일별 통계 집계 시작일(post_source_daily 최솟값 day). 데이터 없으면 empty. */
    Mono<LocalDate> minDay();

    /** 사이트 총계 추이 — from~to 를 granularity 단위로 0-채움한 연속 버킷. */
    Flux<Bucket> timeseries(LocalDate from, LocalDate to, String unit);

    /** 특정 글 추이 — 사이트 총계와 동일하되 post_id 스코프. */
    Flux<Bucket> timeseriesForPost(long postId, LocalDate from, LocalDate to, String unit);

    /** 글별 랭킹 페이지. orderBy 는 호출부가 화이트리스트로 검증한 SQL ORDER BY 절 문자열. */
    Flux<PostRankRow> postsPage(LocalDate from, LocalDate to, String orderBy, int limit, int offset);

    /** 기간 내 조회된(고유) 글 수. */
    Mono<Long> postsCount(LocalDate from, LocalDate to);

    /** 글 메타 단건(없으면 empty — 서비스가 404 매핑). */
    Mono<PostMeta> findPostMeta(long postId);

    /** 유입 성격별 합계(referrer_daily 기준). includeInternal=false 면 INTERNAL 행 자체를 제외(0 기본이 아님). */
    Mono<Map<ReferrerSource, Long>> referrerSourceTotals(LocalDate from, LocalDate to, boolean includeInternal);

    /** 유입 호스트 목록(조회수 내림차순). includeInternal=false 면 INTERNAL 제외. */
    Flux<HostRow> referrerHosts(LocalDate from, LocalDate to, boolean includeInternal);
}
