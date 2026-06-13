package com.wowinfo.web.dto.auth;

/**
 * PUT /api/admin/me 요청 (api-spec §5.9) — 프로필 수정.
 * {@code displayName}·{@code bio}·{@code avatar} 만 수정 가능(username·role·isActive 변경 불가).
 */
public record UpdateProfileRequest(String displayName, String bio, String avatar) {
}
