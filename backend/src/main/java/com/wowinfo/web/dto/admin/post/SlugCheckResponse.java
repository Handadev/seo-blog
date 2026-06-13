package com.wowinfo.web.dto.admin.post;

/**
 * slug 중복 확인 응답 (api-spec §7.3 {@code GET /api/admin/posts/slug-check}).
 * <p>
 * {@code available} = 해당 slug 미사용 여부. {@code suggestion} = 사용 중일 때 제안 대체 slug
 * ({@code -2} suffix 규약), 가용하면 입력 slug 그대로.
 */
public record SlugCheckResponse(boolean available, String suggestion) {
}
