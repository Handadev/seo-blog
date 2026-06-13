package com.wowinfo.web.dto.auth;

import jakarta.validation.constraints.NotBlank;

/** POST /api/admin/auth/login 요청 (api-spec §3.2). */
public record LoginRequest(
        @NotBlank(message = "필수 항목입니다.") String username,
        @NotBlank(message = "필수 항목입니다.") String password) {
}
