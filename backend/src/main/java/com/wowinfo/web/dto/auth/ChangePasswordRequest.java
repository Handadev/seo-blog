package com.wowinfo.web.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * PUT /api/admin/me/password 요청 (api-spec §5.9). 현재 비밀번호 검증 + 새 비밀번호 정책(8자 이상).
 */
public record ChangePasswordRequest(
        @NotBlank(message = "필수 항목입니다.") String currentPassword,
        @NotBlank(message = "필수 항목입니다.")
        @Size(min = 8, message = "8자 이상이어야 합니다.") String newPassword) {
}
