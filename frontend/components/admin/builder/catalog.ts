/*
 * 홈 빌더 블록 카탈로그·옵션 메타 (T7.10). 레퍼런스 admin/home-builder.js CATALOG·기본값 이식.
 *
 * 블록 7종의 표시 메타(이름·설명)와 "블록 추가" 시 채울 기본 opts 를 정의한다.
 * 기본 opts 는 backend HomeLayoutAdminService 의 화이트리스트/enum/범위와 정합한다(422 사전차단).
 * opts 값 제약(enum·범위) 상수도 여기서 단일 정의해 옵션 폼·요약·검증이 공유한다.
 */

import type { HomeBlockType } from "@/lib/admin/home-layout";

/** 블록 카탈로그 항목 — 추가 모달·리스트 메타. */
export interface BlockCatalogEntry {
  type: HomeBlockType;
  name: string;
  desc: string;
  /** "블록 추가" 시 초기 opts(백엔드 검증 통과값). */
  defaults: Record<string, unknown>;
}

/** 정렬 라벨(feed/grid). backend SORT_VALUES 와 정합. */
export const SORT_LABELS: Record<string, string> = {
  latest: "최신순",
  popular: "조회수순",
  title: "제목순",
};

/** postType 라벨(feed/grid). backend POST_TYPE_VALUES 와 정합(§6.6). */
export const POST_TYPE_LABELS: Record<string, string> = {
  all: "전체",
  article: "기사",
  review: "리뷰",
};

/** hero source 라벨. backend HERO_SOURCE_VALUES. */
export const HERO_SOURCE_LABELS: Record<string, string> = {
  auto: "자동 · 최신 헤드라인",
  manual: "수동 선택",
};

/** ad 형식 라벨. backend AD_FORMAT_VALUES. */
export const AD_FORMAT_LABELS: Record<string, string> = {
  leaderboard: "리더보드 970×90",
  inarticle: "인아티클 336×280",
  infeed: "인피드 네이티브",
  box: "사각형 300×250",
};

/** 글목록 표시방식 라벨(postList, M23). backend POST_LIST_DISPLAY_VALUES. */
export const POST_LIST_DISPLAY_LABELS: Record<string, string> = {
  list: "리스트 · 가로형",
  grid: "그리드 · 카드형",
};

/** 열 수 후보(grid/category). backend COLS_VALUES. */
export const COLS_VALUES = [2, 3, 4] as const;

/** count 범위 — feed/grid/category 는 1~24, ranking 은 1~12(backend MAX_FEED_COUNT·ranking 범위). */
export const COUNT_MAX_FEED = 24;
export const COUNT_MAX_RANKING = 12;

/** 블록 7종 카탈로그(순서 = 추가 모달 노출 순서). */
export const CATALOG: Record<HomeBlockType, BlockCatalogEntry> = {
  hero: {
    type: "hero",
    name: "히어로 (헤드라인)",
    desc: "대표 기사 1건을 크게",
    defaults: { title: "오늘의 헤드라인", source: "auto" },
  },
  feed: {
    type: "feed",
    name: "게시글 리스트",
    desc: "썸네일+요약 가로형 리스트",
    defaults: {
      title: "최신 소식",
      sort: "latest",
      postType: "all",
      count: 5,
      inAd: true,
    },
  },
  grid: {
    type: "grid",
    name: "게시글 그리드",
    desc: "카드형 그리드",
    defaults: {
      title: "추천 기사",
      sort: "popular",
      postType: "all",
      count: 6,
      cols: 3,
    },
  },
  category: {
    type: "category",
    name: "카테고리 묶음",
    desc: "특정 카테고리 최신글",
    defaults: { title: "카테고리", count: 4, cols: 2 },
  },
  ranking: {
    type: "ranking",
    name: "인기글 랭킹",
    desc: "조회수 TOP 리스트",
    defaults: { title: "지금 가장 많이 본", count: 5 },
  },
  ad: {
    type: "ad",
    name: "광고 배너",
    desc: "문의받은 직접 판매 배너·이미지+링크",
    defaults: {
      format: "inarticle",
      image: "",
      href: "",
      advertiser: "",
      alt: "",
      newtab: true,
      nofollow: true,
      start: "",
      end: "",
    },
  },
  newsletter: {
    type: "newsletter",
    name: "뉴스레터 CTA",
    desc: "구독 유도 박스",
    defaults: { title: "뉴스레터 구독", desc: "매주 핵심 소식을 메일함으로" },
  },
  postList: {
    type: "postList",
    name: "글 목록",
    desc: "이 카테고리 글 목록(페이지네이션·태그필터)",
    defaults: { display: "list" },
  },
};

/** 홈빌더 카탈로그 순서(추가 모달) — postList 미포함(카테고리 전용). */
export const CATALOG_ORDER: readonly HomeBlockType[] = [
  "hero",
  "feed",
  "grid",
  "category",
  "ranking",
  "ad",
  "newsletter",
];

/** 카테고리 레이아웃 빌더 카탈로그 순서 — 글목록(postList)을 맨 앞에 노출. */
export const CATEGORY_CATALOG_ORDER: readonly HomeBlockType[] = [
  "postList",
  ...CATALOG_ORDER,
];
