/*
 * 관리자 푸터 메뉴 API (M20.3 — 하이브리드 CMS). 권한 EDITOR↑(SecurityConfig 강제).
 * 응답은 no-store(adminFetch 기본). CSRF 는 client.ts 가 자동 처리.
 *
 * 배럴(lib/admin/index.ts)을 건드리지 않기 위해 화면은 이 파일을 직접 import 한다:
 *   import { listFooterGroups, type AdminFooterGroup } from "@/lib/admin/footer";
 *
 * 백엔드 계약(FooterAdminController·*WriteRequest, 통합테스트 기준):
 *  - 그룹 DTO = {id,title,sortOrder} (links 미포함 — 링크는 별도 엔드포인트).
 *  - 링크 DTO = {id,groupId,label,pageSlug,externalHref,sortOrder} (href 아님).
 *    링크 타깃은 pageSlug(내부 /p/{slug}) | externalHref(외부 URL) 중 **정확히 하나**(둘 다/없음=422).
 *  - 재정렬은 그룹·링크 공통 {ids:[...]} 본문, 경로 /groups/order · /links/order.
 *  공개 GET /api/footer 는 백엔드가 [{title,links:[{label,href}]}] 로 평탄화(href = /p/{slug} 또는 외부).
 */

import { adminFetch } from "./client";

/** 푸터 그룹 응답 — 대분류. 링크는 listFooterLinks(groupId) 로 별도 조회한다. */
export interface AdminFooterGroup {
  id: number;
  title: string;
  sortOrder: number;
}

/**
 * 푸터 링크 응답 — 그룹에 매달린 한 줄. pageSlug·externalHref 중 하나만 채워진다
 * (내부 페이지면 pageSlug → 공개 href /p/{pageSlug}, 외부면 externalHref 그대로).
 */
export interface AdminFooterLink {
  id: number;
  groupId: number;
  label: string;
  pageSlug: string | null;
  externalHref: string | null;
  sortOrder: number;
}

/** 그룹 생성/수정 요청. sortOrder 는 옵셔널(미지정 시 0). */
export interface FooterGroupWriteRequest {
  title: string;
  sortOrder?: number;
}

/**
 * 링크 생성/수정 요청. groupId 는 생성 시 필수(수정 시 그룹 이동에 사용).
 * pageSlug·externalHref 중 **정확히 하나**만 보낸다(둘 다/없음이면 백엔드 422).
 */
export interface FooterLinkWriteRequest {
  groupId: number;
  label: string;
  pageSlug?: string | null;
  externalHref?: string | null;
  sortOrder?: number;
}

// ── 그룹 ───────────────────────────────────────────────────────

/** 푸터 그룹 목록 — sortOrder 정렬. no-store. (링크는 listFooterLinks 로 별도 조회.) */
export function listFooterGroups(): Promise<AdminFooterGroup[]> {
  return adminFetch<AdminFooterGroup[]>("/api/admin/footer/groups");
}

/** 그룹 생성 — 201. */
export function createFooterGroup(
  body: FooterGroupWriteRequest,
): Promise<AdminFooterGroup> {
  return adminFetch<AdminFooterGroup>("/api/admin/footer/groups", {
    method: "POST",
    json: body,
  });
}

/** 그룹 수정(제목·정렬) — 200. */
export function updateFooterGroup(
  id: number,
  body: FooterGroupWriteRequest,
): Promise<AdminFooterGroup> {
  return adminFetch<AdminFooterGroup>(`/api/admin/footer/groups/${id}`, {
    method: "PUT",
    json: body,
  });
}

/** 그룹 삭제 — 204(매달린 링크도 CASCADE 삭제). */
export function deleteFooterGroup(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/footer/groups/${id}`, {
    method: "DELETE",
  });
}

/** 원자적 그룹 재정렬 — ids 순서가 곧 sortOrder(0-based). 미존재 id 포함 시 404(부분적용 없음). */
export function reorderFooterGroups(
  ids: number[],
): Promise<AdminFooterGroup[]> {
  return adminFetch<AdminFooterGroup[]>("/api/admin/footer/groups/order", {
    method: "PUT",
    json: { ids },
  });
}

// ── 링크 ───────────────────────────────────────────────────────

/** 링크 목록 — groupId 지정 시 그 그룹만, 미지정이면 전체. sortOrder 정렬. no-store. */
export function listFooterLinks(groupId?: number): Promise<AdminFooterLink[]> {
  const qs = groupId !== undefined ? `?groupId=${groupId}` : "";
  return adminFetch<AdminFooterLink[]>(`/api/admin/footer/links${qs}`);
}

/** 링크 생성 — 201. pageSlug/externalHref 정확히 하나(아니면 422), 미존재 그룹 404. */
export function createFooterLink(
  body: FooterLinkWriteRequest,
): Promise<AdminFooterLink> {
  return adminFetch<AdminFooterLink>("/api/admin/footer/links", {
    method: "POST",
    json: body,
  });
}

/** 링크 수정(label·타깃·그룹 이동) — 200. */
export function updateFooterLink(
  id: number,
  body: FooterLinkWriteRequest,
): Promise<AdminFooterLink> {
  return adminFetch<AdminFooterLink>(`/api/admin/footer/links/${id}`, {
    method: "PUT",
    json: body,
  });
}

/** 링크 삭제 — 204. */
export function deleteFooterLink(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/footer/links/${id}`, {
    method: "DELETE",
  });
}

/**
 * 원자적 링크 재정렬 — ids 순서가 곧 sortOrder(0-based). 한 그룹 내 링크 id 들을 넘긴다
 * (그룹 간 이동은 updateFooterLink 의 groupId 변경). 백엔드 공통 /links/order + {ids}.
 */
export function reorderFooterLinks(
  ids: number[],
): Promise<AdminFooterLink[]> {
  return adminFetch<AdminFooterLink[]>("/api/admin/footer/links/order", {
    method: "PUT",
    json: { ids },
  });
}
