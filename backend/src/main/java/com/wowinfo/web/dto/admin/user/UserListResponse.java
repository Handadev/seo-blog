package com.wowinfo.web.dto.admin.user;

import com.wowinfo.domain.projection.AdminUserPublic;

import java.util.List;

/**
 * 계정 목록 응답 (api-spec §5.3) — {@code GET /api/admin/users} → {@code { "content": [AdminUser] }}.
 * <p>
 * 항목은 민감 필드를 구조적으로 제외한 {@link AdminUserPublic} 프로젝션이다(password_hash·otp_secret 미노출).
 */
public record UserListResponse(List<AdminUserPublic> content) {
}
