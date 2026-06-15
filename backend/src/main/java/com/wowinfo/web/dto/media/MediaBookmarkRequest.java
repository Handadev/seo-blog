package com.wowinfo.web.dto.media;

/**
 * 북마크 토글 요청 (M17, PATCH /api/admin/media/{id}/bookmark).
 * <p>
 * {@code Boolean}(박싱) 으로 선언해 빈 바디/누락 필드가 primitive {@code false} 로 무음 역직렬화되는
 * 것을 방지한다. null 이면 컨트롤러에서 422(VALIDATION_FAILED) 로 거부한다.
 *
 * @param bookmarked true 면 북마크, false 면 해제 (null 불허)
 */
public record MediaBookmarkRequest(Boolean bookmarked) {
}
