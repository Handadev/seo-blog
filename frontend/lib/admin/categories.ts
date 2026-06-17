/*
 * 관리자 카테고리 API (api-spec §5.4, T7.6). 권한 SUPER_ADMIN(프록시/백엔드 강제).
 * 응답은 no-store(adminFetch 기본). CSRF 는 client.ts 가 자동 처리.
 *
 * 배럴(lib/admin/index.ts)을 건드리지 않기 위해 화면은 이 파일을 직접 import 한다:
 *   import { listCategories, type AdminCategory } from "@/lib/admin/categories";
 *
 * 응답은 admin 전용 AdminCategoryDto(공개 CategoryDto + postCount). postCount 는 해당
 *   카테고리에 매달린 전체 글 수(상태 무관) — screen-spec §5.7 "글 수" 컬럼 근거.
 */

import { adminFetch } from "./client";
import type { HomeLayoutBlock } from "@/lib/types";

/** 카테고리 응답(api-spec §2.4 / CategoryDto). 색은 oklch 문자열(D-4 — category 가 진실). */
export interface AdminCategory {
  id: number;
  slug: string;
  name: string;
  /** oklch(...) 문자열. 칩 배경에 그대로 사용. */
  color: string;
  sortOrder: number;
  /** 히어로 설명(≤300자, nullable). */
  description: string | null;
  /** 서브탭 큐레이션 태그 slug 배열(기본 []). */
  subTags: string[];
  /**
   * 카테고리별 공개 레이아웃 블록(M20.2). 홈빌더와 동일한 HomeLayoutBlock 형태.
   * 빈 배열이면 공개 페이지는 현행 기본 렌더로 폴백. 백엔드 계약 필드명 = `layout`.
   */
  layout: HomeLayoutBlock[];
  /** 매달린 전체 글 수(상태 무관) — admin 응답 전용. */
  postCount: number;
}

/** 생성/수정 요청(CategoryWriteRequest). sortOrder·description·subTags·layout 은 옵셔널. */
export interface CategoryWriteRequest {
  slug: string;
  name: string;
  color: string;
  sortOrder?: number;
  description?: string | null;
  subTags?: string[];
  /** 카테고리 레이아웃 블록(M20.2). 미지정/[] 이면 기본 렌더. */
  layout?: HomeLayoutBlock[];
}

/** 카테고리 목록 — sort_order, id 정렬. no-store. */
export function listCategories(): Promise<AdminCategory[]> {
  return adminFetch<AdminCategory[]>("/api/admin/categories");
}

/** 카테고리 생성 — 201 + Location. slug 중복 시 409(CONFLICT). */
export function createCategory(
  body: CategoryWriteRequest,
): Promise<AdminCategory> {
  return adminFetch<AdminCategory>("/api/admin/categories", {
    method: "POST",
    json: body,
  });
}

/** 카테고리 수정 — 200. slug 중복(자기 제외) 409. */
export function updateCategory(
  id: number,
  body: CategoryWriteRequest,
): Promise<AdminCategory> {
  return adminFetch<AdminCategory>(`/api/admin/categories/${id}`, {
    method: "PUT",
    json: body,
  });
}

/** 카테고리 삭제 — 204. 글이 매달려 있으면 409(CONFLICT) — 화면에서 안내. */
export function deleteCategory(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/categories/${id}`, { method: "DELETE" });
}

/**
 * 원자적 재정렬(Q-API-6) — categoryIds 순서가 곧 sort_order(0-based).
 * 단일 트랜잭션으로 일괄 갱신하고 갱신된 목록을 돌려준다.
 */
export function reorderCategories(
  categoryIds: number[],
): Promise<AdminCategory[]> {
  return adminFetch<AdminCategory[]>("/api/admin/categories/order", {
    method: "PUT",
    json: { categoryIds },
  });
}
