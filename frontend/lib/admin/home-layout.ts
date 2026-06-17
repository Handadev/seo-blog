/*
 * 관리자 홈 레이아웃 API (api-spec §5.7, T7.10). 권한 SUPER_ADMIN(프록시/백엔드 강제).
 * 응답은 no-store(adminFetch 기본). CSRF 는 client.ts 가 자동 처리.
 *
 * 배럴(lib/admin/index.ts)을 건드리지 않기 위해 화면은 이 파일을 직접 import 한다:
 *   import { getHomeLayout, updateHomeLayout, type AdminHomeBlock } from "@/lib/admin/home-layout";
 *
 * 계약(backend HomeLayoutAdminController·HomeLayoutAdminService):
 *  - GET  /api/admin/home-layout → {blocks: HomeLayoutBlock[]} — enabled=false·기간밖 블록 포함.
 *  - PUT  /api/admin/home-layout {blocks} → 갱신된 전체. 저장 시 전 페이지 무효화.
 *  - 검증은 백엔드가 권위(블록 type·opts 키 화이트리스트·enum·범위 위반 시 422). 프론트도
 *    클라 검증/클램프해 422 를 사전 차단한다(아래 normalize·검증 헬퍼).
 *
 * 블록 타입은 공개 렌더와 동일한 HomeLayoutBlock(@/lib/types) 을 재사용한다 — 미리보기에서
 * @/components/public/blocks/BlockRenderer·isBlockVisible 를 그대로 쓰기 위함.
 */

import { adminFetch } from "./client";
import type { HomeLayoutBlock } from "@/lib/types";

/**
 * 블록 type(data-model §6.6, backend BLOCK_TYPES + M23 postList).
 * postList 는 카테고리 레이아웃 전용 — 홈빌더 카탈로그엔 노출하지 않는다(CATALOG_ORDER 분기).
 */
export type HomeBlockType =
  | "hero"
  | "feed"
  | "grid"
  | "category"
  | "ranking"
  | "ad"
  | "newsletter"
  | "postList";

/**
 * 관리 화면용 블록 — 공개 HomeLayoutBlock 에 클라 전용 식별자(uid)를 더한다.
 * uid 는 드래그 순서변경·리스트 키·옵션 폼 바인딩용으로만 쓰고, 저장 시엔 제거한다(백엔드 미보관).
 */
export interface AdminHomeBlock {
  /** 클라 전용 안정 식별자(저장 시 제외). */
  uid: number;
  type: HomeBlockType;
  enabled: boolean;
  opts: Record<string, unknown>;
}

/** GET /api/admin/home-layout 응답({blocks}). enabled=false 포함. */
export interface AdminHomeLayoutDto {
  blocks: HomeLayoutBlock[];
}

const PATH = "/api/admin/home-layout";

/** 블록 type 화이트리스트(홈 7종 + 카테고리 전용 postList). */
export const BLOCK_TYPES: readonly HomeBlockType[] = [
  "hero",
  "feed",
  "grid",
  "category",
  "ranking",
  "ad",
  "newsletter",
  "postList",
] as const;

function isBlockType(t: string): t is HomeBlockType {
  return (BLOCK_TYPES as readonly string[]).includes(t);
}

let uidSeq = 1;
/** 새 클라 uid 발급(모듈 단위 단조 증가). */
export function nextUid(): number {
  return uidSeq++;
}

/** 응답 블록(공개 HomeLayoutBlock)을 화면용 AdminHomeBlock 으로(uid 부여). 미지 type 은 제외. */
export function toAdminBlocks(blocks: HomeLayoutBlock[]): AdminHomeBlock[] {
  return blocks
    .filter((b): b is HomeLayoutBlock & { type: HomeBlockType } =>
      typeof b?.type === "string" && isBlockType(b.type),
    )
    .map((b) => ({
      uid: nextUid(),
      type: b.type,
      enabled: b.enabled !== false,
      opts: { ...(b.opts ?? {}) },
    }));
}

/** 화면용 블록 → 저장 본문 블록(uid 제거). */
export function toWireBlocks(blocks: AdminHomeBlock[]): HomeLayoutBlock[] {
  return blocks.map((b) => ({
    type: b.type,
    enabled: b.enabled,
    opts: b.opts,
  }));
}

/** 홈 레이아웃 조회 — 전체 블록(enabled=false 포함). no-store. */
export async function getHomeLayout(): Promise<AdminHomeBlock[]> {
  const dto = await adminFetch<AdminHomeLayoutDto>(PATH);
  return toAdminBlocks(dto?.blocks ?? []);
}

/** 홈 레이아웃 저장 — {blocks} PUT, 갱신된 전체 반환(uid 재부여). */
export async function updateHomeLayout(
  blocks: AdminHomeBlock[],
): Promise<AdminHomeBlock[]> {
  const dto = await adminFetch<AdminHomeLayoutDto>(PATH, {
    method: "PUT",
    json: { blocks: toWireBlocks(blocks) },
  });
  return toAdminBlocks(dto?.blocks ?? []);
}
