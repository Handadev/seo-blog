/*
 * 현재 사용자(me) API (api-spec §5). 권한 EDITOR↑.
 */

import { adminFetch } from "./client";
import type {
  AdminUser,
  ChangePasswordRequest,
  MeUpdateRequest,
} from "./types";

/** 현재 로그인 사용자 — 세션 확인·역할 판별의 단일 소스. 미인증 시 401. */
export function getMe(): Promise<AdminUser> {
  return adminFetch<AdminUser>("/api/admin/me");
}

/** 프로필 수정(표시명·소개·아바타). 갱신된 사용자 반환. */
export function updateMe(body: MeUpdateRequest): Promise<AdminUser> {
  return adminFetch<AdminUser>("/api/admin/me", {
    method: "PUT",
    json: body,
  });
}

/**
 * 비밀번호 변경(204). 성공 시 백엔드가 타 세션 로그아웃 + 현재 세션 토큰 재발급.
 * 갱신된 csrf 쿠키는 Set-Cookie 로 자동 반영된다.
 */
export function changePassword(
  body: ChangePasswordRequest,
): Promise<void> {
  return adminFetch<void>("/api/admin/me/password", {
    method: "PUT",
    json: body,
  });
}
