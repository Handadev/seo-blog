package com.wowinfo.web.dto.admin.user;

/**
 * OTP 재설정 응답 (api-spec §5.3, X-20) — {@code POST /api/admin/users/{id}/otp-reset}.
 * <p>
 * 시크릿 폐기 후 {@code {id, otpEnabled:false}} 만 반환한다. 해당 계정의 다음 로그인이 강제 setup 분기를 탄다.
 */
public record OtpResetResponse(Long id, boolean otpEnabled) {
}
