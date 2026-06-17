/*
 * 관리자 커스텀 페이지 API (M20.3 — 하이브리드 CMS). 권한 EDITOR↑(SecurityConfig 강제).
 * 응답은 no-store(adminFetch 기본). CSRF 는 client.ts 가 자동 처리. 본문 살균은 백엔드.
 *
 * 배럴(lib/admin/index.ts)을 건드리지 않기 위해 화면은 이 파일을 직접 import 한다:
 *   import { listPages, type AdminPage } from "@/lib/admin/pages";
 *
 * 모델: slug·title·body(html)·published·정렬. published=true 만 공개 GET /api/pages/{slug}
 * 에서 노출된다(미발행은 404 → /p/{slug} notFound). 본문은 백엔드가 1차 살균(공개 라우트 2차).
 */

import { adminFetch } from "./client";

/** 페이지 목록 항목 — 본문(body)은 목록 경량화 위해 미포함. */
export interface AdminPageSummary {
  id: number;
  slug: string;
  title: string;
  published: boolean;
  sortOrder: number;
  /**
   * M21.2 — 시스템(법적/소개) 예약 페이지 여부. true 면 slug 변경·삭제가 백엔드에서
   * 차단(409/422)되므로 화면도 slug 입력 잠금·삭제 비활성·"시스템" 배지로 표시한다.
   */
  system: boolean;
  /** ISO-8601 UTC. */
  updatedAt: string;
}

/** 페이지 상세 — 편집 폼 바인딩용(본문 포함). */
export interface AdminPage extends AdminPageSummary {
  /** 백엔드 1차 살균된 본문 HTML. */
  body: string;
}

/** 생성/수정 요청. sortOrder 는 옵셔널. body 는 TipTap 산출 HTML(백엔드 살균). */
export interface PageWriteRequest {
  slug: string;
  title: string;
  body: string;
  published: boolean;
  sortOrder?: number;
}

/** 페이지 목록 — sortOrder·id 정렬. no-store. */
export function listPages(): Promise<AdminPageSummary[]> {
  return adminFetch<AdminPageSummary[]>("/api/admin/pages");
}

/** 페이지 상세(본문 포함). */
export function getPage(id: number): Promise<AdminPage> {
  return adminFetch<AdminPage>(`/api/admin/pages/${id}`);
}

/** 페이지 생성 — 201. slug 중복 시 409(CONFLICT). */
export function createPage(body: PageWriteRequest): Promise<AdminPage> {
  return adminFetch<AdminPage>("/api/admin/pages", {
    method: "POST",
    json: body,
  });
}

/** 페이지 수정 — 200. slug 중복(자기 제외) 409. */
export function updatePage(
  id: number,
  body: PageWriteRequest,
): Promise<AdminPage> {
  return adminFetch<AdminPage>(`/api/admin/pages/${id}`, {
    method: "PUT",
    json: body,
  });
}

/** 페이지 삭제 — 204. (푸터 링크가 참조 중이어도 링크는 깨진 채 남으므로 화면에서 안내 가능.) */
export function deletePage(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/pages/${id}`, { method: "DELETE" });
}
