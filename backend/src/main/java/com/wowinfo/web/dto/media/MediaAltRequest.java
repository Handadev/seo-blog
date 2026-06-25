package com.wowinfo.web.dto.media;

/**
 * alt 수정 요청 (M24.1, PATCH /api/admin/media/{id}/alt).
 * <p>
 * {@code String} 으로 선언해 빈 바디/누락 필드가 null 로 역직렬화되도록 한다. null 이면 컨트롤러에서
 * 422(VALIDATION_FAILED) 로 거부한다(북마크 {@link MediaBookmarkRequest} 패턴).
 *
 * @param alt 대체 텍스트(null 불허 — 빈 문자열은 허용해 alt 초기화에 사용 가능)
 */
public record MediaAltRequest(String alt) {
}
