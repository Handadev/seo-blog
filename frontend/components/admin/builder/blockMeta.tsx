/*
 * 블록 아이콘·요약·게재상태 헬퍼 (T7.10). 레퍼런스 home-builder.js SVG·summary·adStatus 이식.
 */
"use client";

import type { ReactNode } from "react";
import type { HomeBlockType, AdminHomeBlock } from "@/lib/admin/home-layout";
import {
  CATALOG,
  SORT_LABELS,
  POST_TYPE_LABELS,
  AD_FORMAT_LABELS,
  POST_LIST_DISPLAY_LABELS,
} from "./catalog";

/** 블록 type 별 아이콘(레퍼런스 SVG 그대로). */
export const BLOCK_ICONS: Record<HomeBlockType, ReactNode> = {
  hero: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="4" width="18" height="11" rx="2" />
      <path d="M3 19h12M3 22h8" />
    </svg>
  ),
  feed: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="4" width="6" height="6" rx="1" />
      <path d="M12 5h9M12 8h6" />
      <rect x="3" y="14" width="6" height="6" rx="1" />
      <path d="M12 15h9M12 18h6" />
    </svg>
  ),
  grid: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  ),
  category: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  ),
  ranking: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
    </svg>
  ),
  ad: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M7 14V10l2 4 2-4v4M15 10v4h2" />
    </svg>
  ),
  newsletter: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  ),
  postList: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  ),
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const numOr = (v: unknown, d: number): number =>
  typeof v === "number" && Number.isFinite(v)
    ? v
    : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))
      ? Number(v)
      : d;
const truthy = (v: unknown): boolean => v === true;

export type AdStatus = { key: "ended" | "scheduled" | "live"; label: string };

/** ad 블록 게재 상태(start/end, 로컬 자정 기준). 둘 다 비면 null(상시). */
export function adStatus(opts: Record<string, unknown>): AdStatus | null {
  const start = str(opts.start);
  const end = str(opts.end);
  if (!start && !end) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const s = start ? new Date(start + "T00:00:00") : null;
  const e = end ? new Date(end + "T00:00:00") : null;
  if (e && e < today) return { key: "ended", label: "게재 종료" };
  if (s && s > today) return { key: "scheduled", label: "게재 예정" };
  return { key: "live", label: "게재중" };
}

/** 리스트 카드 제목 — feed/grid/category 는 opts.title 우선, 없으면 카탈로그 이름. */
export function blockName(b: AdminHomeBlock): string {
  const t = str(b.opts.title);
  if (
    (b.type === "category" ||
      b.type === "feed" ||
      b.type === "grid" ||
      b.type === "postList") &&
    t
  ) {
    return t;
  }
  return CATALOG[b.type].name;
}

/** 리스트 카드 요약줄(레퍼런스 summary 이식). */
export function blockSummary(b: AdminHomeBlock): string {
  const o = b.opts;
  switch (b.type) {
    case "hero":
      return str(o.source) === "manual" ? "수동 선택" : "자동 · 최신 헤드라인";
    case "feed": {
      const sort = SORT_LABELS[str(o.sort)] ?? SORT_LABELS.latest;
      const pt = POST_TYPE_LABELS[str(o.postType)] ?? POST_TYPE_LABELS.all;
      const inAd = truthy(o.inAd) ? " · 인피드 광고" : "";
      return `${sort} · ${pt} · ${numOr(o.count, 5)}개${inAd}`;
    }
    case "grid": {
      const sort = SORT_LABELS[str(o.sort)] ?? SORT_LABELS.popular;
      const pt = POST_TYPE_LABELS[str(o.postType)] ?? POST_TYPE_LABELS.all;
      return `${sort} · ${pt} · ${numOr(o.count, 6)}개 · ${numOr(o.cols, 3)}열`;
    }
    case "category":
      return `${str(o.category) || "미지정"} · ${numOr(o.count, 4)}개 · ${numOr(o.cols, 2)}열`;
    case "ranking":
      return `조회수 TOP ${numOr(o.count, 5)}`;
    case "ad": {
      const fmt = AD_FORMAT_LABELS[str(o.format)] ?? AD_FORMAT_LABELS.inarticle;
      const who = str(o.advertiser) ? ` · ${str(o.advertiser)}` : "";
      const noImg = str(o.image) ? "" : " · 이미지 없음";
      const st = adStatus(o);
      return `${fmt}${who}${noImg}${st ? ` · ${st.label}` : ""}`;
    }
    case "newsletter":
      return "이메일 구독 폼";
    case "postList":
      return POST_LIST_DISPLAY_LABELS[str(o.display)] ?? POST_LIST_DISPLAY_LABELS.list;
    default:
      return "";
  }
}
