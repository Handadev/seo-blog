/*
 * 인증 API (api-spec §3). 모두 POST, CSRF 미적용(인증 경로).
 * 쿠키 동작은 백엔드 Set-Cookie 가 담당 — 프론트는 본문만 다룬다.
 */

import { adminFetch } from "./client";
import type {
  AuthSession,
  LoginResult,
  OtpSetupResult,
} from "./types";

/**
 * 1차 인증 — 아이디·비밀번호. 성공 시 otp_pending 쿠키 발급.
 * setupRequired=true 면 OTP 미등록 → otpSetup() 선행.
 */
export function login(
  username: string,
  password: string,
): Promise<LoginResult> {
  return adminFetch<LoginResult>("/api/admin/auth/login", {
    method: "POST",
    json: { username, password },
  });
}

/**
 * OTP 등록 — otp_pending 쿠키로 인증된 미등록 계정에 시크릿 발급.
 * provisioningUri 로 QR 표시, secret 은 수동 입력 폴백.
 */
export function otpSetup(): Promise<OtpSetupResult> {
  return adminFetch<OtpSetupResult>("/api/admin/auth/otp/setup", {
    method: "POST",
  });
}

/**
 * 2차 인증 — TOTP 6자리. 성공 시 access/refresh/csrf 쿠키 발급 +
 * 인증된 사용자 반환. 최초 등록 계정은 이 호출로 otp_enabled 확정.
 */
export function otpVerify(code: string): Promise<AuthSession> {
  return adminFetch<AuthSession>("/api/admin/auth/otp", {
    method: "POST",
    json: { code },
  });
}

/**
 * 토큰 회전 — refresh_token 쿠키로 새 access/refresh/csrf 재발급.
 * 재사용 탐지 시 409. 보통은 client.ts 의 401 자동 재시도가 처리하지만,
 * 명시적 세션 확인용으로 노출한다.
 */
export function refresh(): Promise<AuthSession> {
  return adminFetch<AuthSession>("/api/admin/auth/refresh", {
    method: "POST",
  });
}

/** 로그아웃 — refresh 폐기 + 쿠키 삭제(204). */
export function logout(): Promise<void> {
  return adminFetch<void>("/api/admin/auth/logout", { method: "POST" });
}
