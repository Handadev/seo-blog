/*
 * 관리자 태그 API (api-spec §5.5, T7.7). 권한 SUPER_ADMIN(프록시/백엔드 강제).
 * 응답은 no-store(adminFetch 기본). CSRF 는 client.ts 가 자동 처리.
 *
 * 배럴(lib/admin/index.ts)을 건드리지 않기 위해 화면은 이 파일을 직접 import 한다:
 *   import { listTags, mergeTags, type AdminTag } from "@/lib/admin/tags";
 *
 * 응답은 admin 전용 AdminTagDto(공개 TagDto + postCount). 공개 인기 태그(TagWithCountDto)는
 *   PUBLISHED 만 세지만 admin 의 postCount 는 상태 무관 전체 연결 글 수다 — screen-spec §5.8
 *   "글 수" 컬럼·병합 판단 근거.
 */

import { adminFetch } from "./client";

/** 태그 응답(admin 전용 AdminTagDto = 공개 TagDto + postCount). */
export interface AdminTag {
  id: number;
  slug: string;
  name: string;
  /** 연결된 전체 글 수(상태 무관) — admin 응답 전용. */
  postCount: number;
}

/** 생성/수정 요청(TagWriteRequest). slug 미지정 시 백엔드가 name 기반 자동생성. */
export interface TagWriteRequest {
  /** nullable — 미지정 시 name slugify. */
  slug?: string | null;
  name: string;
}

/** 병합 요청(TagMergeRequest). source 에 target 포함 시 422. */
export interface TagMergeRequest {
  sourceTagIds: number[];
  targetTagId: number;
}

/** 병합 응답(TagMergeResponse) — affectedPosts 는 source 가 매달린 distinct 글 수. */
export interface TagMergeResult {
  targetTagId: number;
  mergedCount: number;
  affectedPosts: number;
}

/** 태그 목록/검색 — q 있으면 name ILIKE, 없으면 전체. name 가나다순. no-store. */
export function listTags(q?: string): Promise<AdminTag[]> {
  const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
  return adminFetch<AdminTag[]>(`/api/admin/tags${qs}`);
}

/** 태그 생성 — 201 + Location. name 중복 시 409(CONFLICT). */
export function createTag(body: TagWriteRequest): Promise<AdminTag> {
  return adminFetch<AdminTag>("/api/admin/tags", { method: "POST", json: body });
}

/** 태그 수정 — 200. name/slug 중복(자기 제외) 409. */
export function updateTag(
  id: number,
  body: TagWriteRequest,
): Promise<AdminTag> {
  return adminFetch<AdminTag>(`/api/admin/tags/${id}`, {
    method: "PUT",
    json: body,
  });
}

/** 태그 삭제 — 204. post_tag 연결만 CASCADE 제거(글 자체는 보존). */
export function deleteTag(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/tags/${id}`, { method: "DELETE" });
}

/**
 * 태그 병합 — source 태그들을 target 으로 합친다(되돌릴 수 없음).
 * 영향 글의 post_tag 를 target 으로 재지정·중복 정리 후 소스 삭제. 단일 트랜잭션.
 */
export function mergeTags(body: TagMergeRequest): Promise<TagMergeResult> {
  return adminFetch<TagMergeResult>("/api/admin/tags/merge", {
    method: "POST",
    json: body,
  });
}
