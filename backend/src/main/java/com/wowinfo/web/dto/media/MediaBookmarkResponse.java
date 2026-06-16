package com.wowinfo.web.dto.media;

/**
 * 북마크 토글 응답 (M17, PATCH /api/admin/media/{id}/bookmark).
 *
 * @param id         media id
 * @param bookmarked 갱신된 북마크 상태
 */
public record MediaBookmarkResponse(Long id, boolean bookmarked) {
}
