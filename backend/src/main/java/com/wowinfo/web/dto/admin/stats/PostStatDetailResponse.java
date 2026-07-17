package com.wowinfo.web.dto.admin.stats;

import com.wowinfo.domain.enums.ReferrerSource;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * {@code GET /api/admin/stats/posts/{id}} 응답(M26, design-brief-m26-stats.md §1.4).
 *
 * @param totalViewsAllTime post.view_count(전체 누적, 기간과 무관)
 * @param views             기간 내 조회수
 * @param buckets           기간 내 추이(0-채움)
 * @param sources           기간 내 source 5종 분해(0 기본값 포함)
 */
public record PostStatDetailResponse(
        long postId,
        String title,
        String slug,
        String categoryName,
        OffsetDateTime publishedAt,
        long totalViewsAllTime,
        long views,
        List<TimeseriesBucket> buckets,
        Map<ReferrerSource, Long> sources
) {
}
