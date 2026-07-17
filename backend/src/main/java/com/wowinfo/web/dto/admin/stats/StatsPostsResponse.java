package com.wowinfo.web.dto.admin.stats;

import java.util.List;

/**
 * {@code GET /api/admin/stats/posts} 응답(M26, design-brief-m26-stats.md §1.3).
 * <p>
 * 기존 {@code PageResponse} 대신 브리프 §1.3 계약(필드명 {@code total}·{@code items})을 그대로 따른다 —
 * 프론트 디자인 산출물이 이 형태로 나온다(팀리드 지시).
 */
public record StatsPostsResponse(
        int page,
        int size,
        long total,
        List<PostStatItem> items
) {
}
