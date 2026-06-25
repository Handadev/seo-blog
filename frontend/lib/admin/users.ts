/*
 * 관리자 계정 API (M7 — T7.8). 권한 SUPER_ADMIN. 응답은 no-store(adminFetch 기본).
 *
 * 백엔드 계약(backend AdminUserController·AdminUserService, api-spec §5.3):
 *  - GET    /api/admin/users           → { content: AdminUserPublic[] }(생성순)
 *  - POST   /api/admin/users           → 201 + AdminUserPublic. username 중복 409(CONFLICT).
 *  - PUT    /api/admin/users/{id}      → 200 + AdminUserPublic. 부분 갱신(isActive 토글 포함).
 *  - DELETE /api/admin/users/{id}      → 204. 작성 글 있으면 409(비활성화 유도, X-1).
 *  - POST   /api/admin/users/{id}/otp-reset → 200 { id, otpEnabled:false }(X-20).
 *
 * 락아웃 가드: 마지막 활성 SUPER_ADMIN 의 강등·비활성·삭제는 백엔드가 409(CONFLICT).
 * 화면은 AdminApiError.status===409(또는 code CONFLICT) 를 토스트로 안내한다.
 *
 * 민감 필드(passwordHash·otpSecret)는 AdminUserPublic 프로젝션이 구조적으로 제외한다(X-10).
 * lib/admin/index.ts(불변)는 수정하지 않으므로, 이 모듈은 "@/lib/admin/users" 로 직접 import 한다.
 */

import { adminFetch } from "./client";
import type { AdminRole } from "./types";

/**
 * 관리자 계정 공개 프로젝션 (AdminUserPublic) — 목록·생성·수정 응답.
 * 민감 필드 없음. bio·avatar 는 빈 문자열 가능, lastLoginAt 은 미로그인 시 null.
 */
export interface AdminUserPublic {
  id: number;
  username: string;
  role: AdminRole;
  displayName: string;
  bio: string | null;
  avatar: string | null;
  /** OTP 등록 완료 여부. */
  otpEnabled: boolean;
  /** 활성/비활성(false 면 로그인 거부, X-1). */
  isActive: boolean;
  /** ISO-8601 UTC. */
  createdAt: string;
  /** ISO-8601 UTC, 미로그인 시 null. */
  lastLoginAt: string | null;
  /** 자주 쓰는 작성자 필명 목록(M25) — 글별 작성자명 콤보박스 제안용(≤60·중복/빈값 제거·cap). */
  penNames: string[];
}

/** GET /api/admin/users 응답 래퍼. */
export interface UserListResponse {
  content: AdminUserPublic[];
}

/**
 * 계정 생성 요청 (UserCreateRequest). username·password·displayName 필수.
 * role 미지정 시 백엔드가 EDITOR 기본. password 는 8자 이상(서버 검증).
 */
export interface UserCreateRequest {
  username: string;
  password: string;
  role?: AdminRole;
  displayName: string;
  bio?: string;
  avatar?: string;
}

/**
 * 계정 수정 요청 (UserUpdateRequest) — 전부 선택(부분 갱신). null/미지정은 기존값 유지.
 * password 제공 시에만 재해싱. isActive 로 삭제 대신 비활성화(X-1).
 */
export interface UserUpdateRequest {
  role?: AdminRole;
  displayName?: string;
  bio?: string;
  avatar?: string;
  password?: string;
  isActive?: boolean;
  /** 작성자 필명 목록(M25) — 백엔드가 정규화·검증(≤60·중복/빈값 제거·cap). */
  penNames?: string[];
}

/** POST /api/admin/users/{id}/otp-reset 응답. */
export interface OtpResetResponse {
  id: number;
  otpEnabled: boolean;
}

/** 계정 목록 — 생성순. 민감 필드 제외. */
export function listUsers(): Promise<UserListResponse> {
  return adminFetch<UserListResponse>("/api/admin/users");
}

/** 계정 생성 — 201 + 생성된 계정. username 중복 시 409. */
export function createUser(body: UserCreateRequest): Promise<AdminUserPublic> {
  return adminFetch<AdminUserPublic>("/api/admin/users", {
    method: "POST",
    json: body,
  });
}

/** 계정 수정(부분 갱신) — 갱신된 계정 반환. 마지막 SUPER_ADMIN 강등·비활성은 409. */
export function updateUser(
  id: number,
  body: UserUpdateRequest,
): Promise<AdminUserPublic> {
  return adminFetch<AdminUserPublic>(`/api/admin/users/${id}`, {
    method: "PUT",
    json: body,
  });
}

/** 계정 삭제(204). 작성 글 있으면 409(비활성화 유도), 마지막 SUPER_ADMIN 도 409. */
export function deleteUser(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/users/${id}`, { method: "DELETE" });
}

/** OTP 재설정 — 시크릿 폐기, 다음 로그인 시 강제 재등록. { id, otpEnabled:false }. */
export function resetOtp(id: number): Promise<OtpResetResponse> {
  return adminFetch<OtpResetResponse>(`/api/admin/users/${id}/otp-reset`, {
    method: "POST",
  });
}
