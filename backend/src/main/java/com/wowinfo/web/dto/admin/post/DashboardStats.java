package com.wowinfo.web.dto.admin.post;

/**
 * 대시보드 누적 집계 (api-spec §7.3 {@code GET /api/admin/dashboard/stats}, X-21).
 * <p>
 * MVP 는 누적 4값만 — delta·기간 통계는 제외(X-21).
 *
 * @param posts      전체 글 수
 * @param published  PUBLISHED 글 수
 * @param drafts     DRAFT 글 수(예약 포함)
 * @param totalViews 누적 조회수 합(view_count 합)
 */
public record DashboardStats(long posts, long published, long drafts, long totalViews) {
}
