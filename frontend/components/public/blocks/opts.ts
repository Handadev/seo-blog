/*
 * 홈 블록 opts 파서 (data-model §6.6).
 *
 * GET /api/home-layout 의 블록 opts 는 타입별 키가 달라 Record<string, unknown> 로 온다.
 * 여기서 블록별로 안전하게 좁혀(narrow) 기본값을 채운다 — 빠진 키·잘못된 타입은 기본값 폴백.
 * 모든 파서는 순수 함수이며 서버에서 실행된다.
 */

// ── 원시 추출 헬퍼 ───────────────────────────────────────────────
function str(v: unknown): string | undefined {
  return typeof v === "string" && v !== "" ? v : undefined;
}
function num(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}
function bool(v: unknown): boolean | undefined {
  if (typeof v === "boolean") return v;
  return undefined;
}
/** 후보 집합 중 하나로 좁히고, 아니면 기본값. */
function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v)
    ? (v as T)
    : fallback;
}

// ── 공유 타입 ────────────────────────────────────────────────────
export type PostSort = "latest" | "popular" | "title";
export type PostTypeFilter = "all" | "article" | "review";
export type GridCols = 2 | 3 | 4;
export type AdFormat = "leaderboard" | "inarticle" | "infeed" | "box";

const POST_SORTS = ["latest", "popular", "title"] as const;
const POST_TYPES = ["all", "article", "review"] as const;
const AD_FORMATS = ["leaderboard", "inarticle", "infeed", "box"] as const;

/** 정렬 → getPosts sort 파라미터(타입 동일하지만 명시). */
export function toApiSort(sort: PostSort): "latest" | "popular" | "title" {
  return sort;
}

/** postType(all/article/review) → getPosts type 파라미터(undefined=전체). (X-32) */
export function toApiType(
  postType: PostTypeFilter,
): "ARTICLE" | "REVIEW" | undefined {
  if (postType === "article") return "ARTICLE";
  if (postType === "review") return "REVIEW";
  return undefined;
}

/** cols 값을 2/3/4 로 클램프(기본 3). */
function toCols(v: unknown): GridCols {
  const n = num(v);
  if (n === 2 || n === 4) return n;
  return 3;
}

/** count 를 정수로 클램프. min~max 범위 밖이면 fallback. */
function toCount(v: unknown, fallback: number, min = 1, max = 24): number {
  const n = num(v);
  if (n === undefined) return fallback;
  const i = Math.trunc(n);
  if (i < min) return min;
  if (i > max) return max;
  return i;
}

// ── 블록별 opts ──────────────────────────────────────────────────

export interface HeroOpts {
  title: string;
  source: "auto" | "manual";
  /** manual 시 대상 글 id. */
  postId?: number;
}
export function parseHero(opts: Record<string, unknown>): HeroOpts {
  return {
    title: str(opts.title) ?? "",
    source: oneOf(opts.source, ["auto", "manual"] as const, "auto"),
    postId: num(opts.postId),
  };
}

export interface FeedOpts {
  title: string;
  sort: PostSort;
  category?: string;
  postType: PostTypeFilter;
  count: number;
  inAd: boolean;
}
export function parseFeed(opts: Record<string, unknown>): FeedOpts {
  return {
    title: str(opts.title) ?? "",
    sort: oneOf(opts.sort, POST_SORTS, "latest"),
    category: str(opts.category),
    postType: oneOf(opts.postType, POST_TYPES, "all"),
    count: toCount(opts.count, 6),
    inAd: bool(opts.inAd) ?? false,
  };
}

export interface GridOpts {
  title: string;
  sort: PostSort;
  category?: string;
  postType: PostTypeFilter;
  count: number;
  cols: GridCols;
}
export function parseGrid(opts: Record<string, unknown>): GridOpts {
  return {
    title: str(opts.title) ?? "",
    sort: oneOf(opts.sort, POST_SORTS, "popular"),
    category: str(opts.category),
    postType: oneOf(opts.postType, POST_TYPES, "all"),
    count: toCount(opts.count, 6),
    cols: toCols(opts.cols),
  };
}

export interface CategoryOpts {
  title: string;
  category?: string;
  count: number;
  cols: GridCols;
}
export function parseCategory(opts: Record<string, unknown>): CategoryOpts {
  return {
    title: str(opts.title) ?? "",
    category: str(opts.category),
    count: toCount(opts.count, 4),
    cols: toCols(opts.cols),
  };
}

export interface RankingOpts {
  title: string;
  /** 1~12 (랭킹 API 범위). */
  count: number;
}
export function parseRanking(opts: Record<string, unknown>): RankingOpts {
  return {
    title: str(opts.title) ?? "",
    count: toCount(opts.count, 10, 1, 12),
  };
}

export interface AdOpts {
  format: AdFormat;
  image?: string;
  href?: string;
  advertiser?: string;
  alt?: string;
  newtab: boolean;
  nofollow: boolean;
  /** YYYY-MM-DD (KST). 미지정이면 제한 없음. */
  start?: string;
  end?: string;
}
export function parseAd(opts: Record<string, unknown>): AdOpts {
  return {
    format: oneOf(opts.format, AD_FORMATS, "leaderboard"),
    image: str(opts.image),
    href: str(opts.href),
    advertiser: str(opts.advertiser),
    alt: str(opts.alt),
    newtab: bool(opts.newtab) ?? true,
    nofollow: bool(opts.nofollow) ?? true,
    start: str(opts.start),
    end: str(opts.end),
  };
}

export type PostListDisplay = "grid" | "list";

const POST_LIST_DISPLAYS = ["grid", "list"] as const;

export interface PostListOpts {
  title: string;
  /** 표시 방식 — 기본 list(M23). */
  display: PostListDisplay;
}
export function parsePostList(opts: Record<string, unknown>): PostListOpts {
  return {
    title: str(opts.title) ?? "",
    display: oneOf(opts.display, POST_LIST_DISPLAYS, "list"),
  };
}

export interface NewsletterOpts {
  title: string;
  desc: string;
}
export function parseNewsletter(opts: Record<string, unknown>): NewsletterOpts {
  return {
    title: str(opts.title) ?? "뉴스레터 구독",
    desc: str(opts.desc) ?? "",
  };
}
