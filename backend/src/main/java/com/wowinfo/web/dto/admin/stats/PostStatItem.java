package com.wowinfo.web.dto.admin.stats;

import com.wowinfo.domain.enums.ReferrerSource;

import java.util.Map;

/**
 * 글별 랭킹 한 행(M26, design-brief-m26-stats.md §1.3).
 *
 * @param sources source 5종 전부 포함(0 기본값), enum 선언 순(SEARCH/SOCIAL/REFERRAL/DIRECT/INTERNAL)
 * @param share   기간 내 전체 조회수 대비 비중(%, 소수 2자리 반올림)
 */
public record PostStatItem(
        long postId,
        String title,
        String slug,
        String categoryName,
        long views,
        double share,
        Map<ReferrerSource, Long> sources
) {
}
