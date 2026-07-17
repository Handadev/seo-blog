package com.wowinfo.web.dto.admin.stats;

import com.wowinfo.domain.enums.ReferrerSource;

/**
 * 유입 호스트 한 행(M26, design-brief-m26-stats.md §1.5).
 *
 * @param host   정규화된 호스트명 또는 괄호 버킷({@code (direct)}·{@code (internal)}·{@code (other)})
 * @param share  필터 적용 후 총 조회수 대비 비중(%, 소수 2자리 반올림)
 */
public record HostStat(
        String host,
        ReferrerSource source,
        long views,
        double share
) {
}
