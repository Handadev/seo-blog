package com.wowinfo.web.dto.auth;

/** POST /api/admin/auth/login 응답 (api-spec §3.2) — {@code {otpPending, setupRequired}}. */
public record LoginResponse(boolean otpPending, boolean setupRequired) {
}
