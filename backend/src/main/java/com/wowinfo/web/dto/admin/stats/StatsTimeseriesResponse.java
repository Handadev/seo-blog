package com.wowinfo.web.dto.admin.stats;

import java.util.List;

/**
 * {@code GET /api/admin/stats/timeseries} 응답(M26, design-brief-m26-stats.md §1.2).
 *
 * @param granularity 요청 단위(day|week|month) — 화이트리스트 매핑 후 값
 * @param buckets     현재 기간 시계열(0-채움)
 * @param prevBuckets 직전 동일 길이 기간 시계열(0-채움) — 비교선 렌더용
 */
public record StatsTimeseriesResponse(
        String granularity,
        List<TimeseriesBucket> buckets,
        List<TimeseriesBucket> prevBuckets
) {
}
