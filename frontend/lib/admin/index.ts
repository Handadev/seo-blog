/*
 * 관리자 API 클라이언트 배럴 (M6 — T6.15).
 *
 * 2단계 워커(로그인·대시보드/글목록·에디터)는 여기서 도메인 함수와 타입을 가져온다.
 *   import { adminApi, AdminApiError } from "@/lib/admin";
 *   import type { AdminUser, AdminPostSummary } from "@/lib/admin";
 *
 * 도메인 함수는 네임스페이스로 묶어 충돌 없이 노출한다(adminApi.auth.login 등).
 * 코어(adminFetch)·에러(AdminApiError)는 직접 노출한다.
 */

import * as auth from "./auth";
import * as me from "./me";
import * as posts from "./posts";
import * as upload from "./upload";
import * as media from "./media";

export { adminFetch, AdminApiError, setAuthExpiredHandler } from "./client";
export type { AdminFetchOptions } from "./client";

/** 도메인별 함수 묶음 — adminApi.posts.list(), adminApi.auth.login() 등. */
export const adminApi = {
  auth,
  me,
  posts,
  upload,
  media,
};

// 개별 함수 직접 import 도 지원(트리셰이킹 친화).
export * as authApi from "./auth";
export * as meApi from "./me";
export * as postsApi from "./posts";
export * as uploadApi from "./upload";
export * as mediaApi from "./media";
export type { UploadOptions, UploadUsage } from "./upload";

// 타입 전량 재수출.
export type * from "./types";
