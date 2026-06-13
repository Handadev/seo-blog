package com.wowinfo.web.dto.auth;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.enums.AdminRole;

/**
 * OTP 검증 성공 응답의 {@code user} 요약 (api-spec §3.3) — 민감필드 제외.
 * 전체 프로필은 {@code GET /api/admin/me}({@link com.wowinfo.domain.projection.AdminUserPublic}).
 */
public record AuthUserResponse(Long id, String username, AdminRole role, String displayName, Boolean otpEnabled) {

    public static AuthUserResponse from(AdminUser u) {
        return new AuthUserResponse(u.getId(), u.getUsername(), u.getRole(), u.getDisplayName(), u.getOtpEnabled());
    }
}
