/*
 * 글 관리 API (api-spec §5). 권한 EDITOR↑. 목록·통계는 no-store(항상 최신).
 */

import { adminFetch } from "./client";
import type {
  AdminPostDetail,
  AdminPostListParams,
  AdminPostSummary,
  DashboardStats,
  PostCreateResult,
  PostWriteRequest,
  PreviewTokenResult,
  SlugCheckResult,
} from "./types";
import type { PageResponse } from "@/lib/types";

/** 빈 값/undefined 를 떨궈 쿼리스트링을 만든다(공개 api.ts buildQuery 동형). */
function buildQuery(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    sp.set(key, String(value));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

/** 글 목록 — 페이징 래퍼. status ALL/PUBLISHED/DRAFT/SCHEDULED, no-store. */
export function listPosts(
  params: AdminPostListParams = {},
): Promise<PageResponse<AdminPostSummary>> {
  return adminFetch<PageResponse<AdminPostSummary>>(
    `/api/admin/posts${buildQuery(params as Record<string, unknown>)}`,
  );
}

/** 편집 로드 — 단일 글 상세(미발행 포함). 없으면 404(POST_NOT_FOUND). */
export function getPost(id: number): Promise<AdminPostDetail> {
  return adminFetch<AdminPostDetail>(`/api/admin/posts/${id}`);
}

/** 글 생성 — 201 + Location. {id,slug} 반환. */
export function createPost(
  body: PostWriteRequest,
): Promise<PostCreateResult> {
  return adminFetch<PostCreateResult>("/api/admin/posts", {
    method: "POST",
    json: body,
  });
}

/** 글 수정 — 갱신된 상세 반환. */
export function updatePost(
  id: number,
  body: PostWriteRequest,
): Promise<AdminPostDetail> {
  return adminFetch<AdminPostDetail>(`/api/admin/posts/${id}`, {
    method: "PUT",
    json: body,
  });
}

/** 글 삭제(204). */
export function deletePost(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/posts/${id}`, { method: "DELETE" });
}

/**
 * slug 중복 확인 — {available, suggestion}. 편집 중인 글은 excludeId 로 자기 제외.
 */
export function slugCheck(
  slug: string,
  excludeId?: number,
): Promise<SlugCheckResult> {
  return adminFetch<SlugCheckResult>(
    `/api/admin/posts/slug-check${buildQuery({ slug, excludeId })}`,
  );
}

/** 대시보드 통계 — {posts,published,drafts,totalViews}. no-store. */
export function dashboardStats(): Promise<DashboardStats> {
  return adminFetch<DashboardStats>("/api/admin/posts/dashboard/stats");
}

/**
 * 프리뷰 토큰 발급 — {token,expiresAt}. 미발행 글을 토큰으로 미리보기.
 */
export function previewToken(id: number): Promise<PreviewTokenResult> {
  return adminFetch<PreviewTokenResult>(
    `/api/admin/posts/${id}/preview-token`,
    { method: "POST" },
  );
}
