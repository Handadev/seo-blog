package com.wowinfo.web.dto.admin.stats;

import com.wowinfo.domain.enums.ReferrerSource;

import java.util.List;
import java.util.Map;

/**
 * {@code GET /api/admin/stats/referrers} 응답(M26, design-brief-m26-stats.md §1.5).
 * <p>
 * {@code includeInternal=false}(기본)면 {@code sources}·{@code hosts} 둘 다 INTERNAL 을 제외한다(0 이 아니라
 * 키 자체 생략 — design-brief §2.4). {@code hosts} 는 조회수 내림차순 전체 목록(프론트가 상위 N 만 우선 표시).
 */
public record StatsReferrersResponse(
        Map<ReferrerSource, Long> sources,
        List<HostStat> hosts
) {
}
