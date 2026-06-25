package com.wowinfo.web.dto.media;

/**
 * alt 수정 응답 (M24.1, PATCH /api/admin/media/{id}/alt).
 *
 * @param id  media id
 * @param alt 갱신된 대체 텍스트(빈 문자열이면 null 로 저장 후 null 반환)
 */
public record MediaAltResponse(Long id, String alt) {
}
