package com.wowinfo.web.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/** POST /api/admin/auth/otp 요청 (api-spec §3.3) — TOTP 6자리. */
public record OtpVerifyRequest(
        @NotBlank(message = "필수 항목입니다.")
        @Pattern(regexp = "\\d{6}", message = "6자리 숫자여야 합니다.")
        String code) {
}
