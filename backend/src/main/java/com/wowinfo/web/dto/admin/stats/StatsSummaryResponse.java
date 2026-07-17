package com.wowinfo.web.dto.admin.stats;

import java.time.LocalDate;

/**
 * {@code GET /api/admin/stats/summary} 응답(M26, design-brief-m26-stats.md §1.1).
 *
 * @param from               조회 시작일
 * @param to                 조회 종료일
 * @param views              기간 조회수(post_source_daily 합산)
 * @param prevViews          직전 동일 길이 기간 조회수
 * @param deltaPct           증감률(%, 소수 2자리 반올림). prevViews=0 이면 null(정의 불가) — 단 views 도 0 이면 0.0
 * @param dailyAvg           일평균 조회수(views / 기간일수, 반올림)
 * @param searchShare        기간 내 SEARCH 비중(%, 소수 2자리 반올림). views=0 이면 0.0
 * @param totalViewsAllTime  전체 누적 조회수(post.view_count 합) — 기간 합계와 일치하지 않음(C-1)
 * @param statsSince         일별 통계 집계 시작일(post_source_daily 최솟값 day). 데이터 없으면 null
 */
public record StatsSummaryResponse(
        LocalDate from,
        LocalDate to,
        long views,
        long prevViews,
        Double deltaPct,
        long dailyAvg,
        double searchShare,
        long totalViewsAllTime,
        LocalDate statsSince
) {
}
