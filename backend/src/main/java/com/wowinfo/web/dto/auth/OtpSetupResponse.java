package com.wowinfo.web.dto.auth;

/** POST /api/admin/auth/otp/setup 응답 (api-spec §3.4) — secret 1회 노출 + provisioning URI. */
public record OtpSetupResponse(String secret, String provisioningUri) {
}
