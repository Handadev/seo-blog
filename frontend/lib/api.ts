/*
 * 서버 컴포넌트용 백엔드 API 클라이언트 (M3 — T3.5).
 *
 * - 베이스 URL: INTERNAL_API_BASE (compose 네트워크에선 http://backend:8080,
 *   호스트 직접 실행 시 http://localhost:8080). 서버 전용 — 브라우저 번들 노출 금지.
 * - 캐시 태그 규약(seo-rendering §6.1): 목록계 'posts', 글 'post:{slug}',
 *   카테고리 'category:{slug}', 태그 'tag:{slug}', 홈 'home-layout', 테마 'theme'.
 *   on-demand 무효화(revalidateTag)는 M6(webhook)에서 활성화되고, 여기서는 fetch 에
 *   태그를 부여해 그 전제를 마련한다.
 * - 에러: 비-2xx 는 ApiError 로 던진다. 글 상세만 404 를 null 로 구분(상세 라우트의
 *   301 폴백 분기용, T3.12).
 */

import type {
  CategoryDto,
  ContentResponse,
  HomeLayoutDto,
  PageResponse,
  PostDetail,
  PostSummary,
  PublicFooterGroup,
  PublicPage,
  PublicSettingsDto,
  RedirectResultDto,
  SearchParams,
  TagWithCountDto,
  ThemeConfigDto,
} from "./types";

// 서버 컴포넌트(SSR): INTERNAL_API_BASE 로 백엔드 직접 호출(compose 망/localhost).
const SERVER_API_BASE = process.env.INTERNAL_API_BASE ?? "http://localhost:8080";

/**
 * 호출 컨텍스트별 base URL.
 *  - 서버(typeof window === "undefined"): SERVER_API_BASE(INTERNAL_API_BASE) 직접.
 *  - 브라우저: NEXT_PUBLIC_API_BASE(기본 빈값) → same-origin 상대경로 /api/* (dev rewrite·운영 nginx).
 * 클라이언트 컴포넌트가 공개 apiGet 을 호출해도 :8080 직접(크로스 오리진/CORS 실패)이 아니라
 * 프록시 경유 same-origin 으로 나간다.
 */
function apiBase(): string {
  return typeof window === "undefined"
    ? SERVER_API_BASE
    : process.env.NEXT_PUBLIC_API_BASE ?? "";
}

export interface ApiFetchOptions {
  /** Next 캐시 태그 — revalidateTag 무효화 대상 (seo-rendering §6.1) */
  tags?: string[];
  /** 시간 기반 ISR 재검증 주기(초). 미지정 시 Next 기본 동작 */
  revalidate?: number | false;
  /** no-store(동적 렌더) 강제 — search·view·admin 응답 등 */
  noStore?: boolean;
  /** 추가 헤더 */
  headers?: Record<string, string>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * 백엔드 GET 호출 후 JSON 파싱. 비-2xx 는 ApiError 로 던진다.
 * @param path "/api/..." 로 시작하는 경로
 */
export async function apiGet<T>(
  path: string,
  opts: ApiFetchOptions = {},
): Promise<T> {
  const url = `${apiBase()}${path}`;

  const next: { tags?: string[]; revalidate?: number | false } = {};
  if (opts.tags) next.tags = opts.tags;
  if (opts.revalidate !== undefined) next.revalidate = opts.revalidate;

  const res = await fetch(url, {
    headers: { Accept: "application/json", ...opts.headers },
    ...(opts.noStore ? { cache: "no-store" } : { next }),
  });

  if (!res.ok) {
    throw new ApiError(res.status, path, `GET ${path} → ${res.status}`);
  }
  return (await res.json()) as T;
}

/** 시간 기반 fallback revalidate(초) — on-demand 무효화 누락 대비 안전망(seo-rendering §6.3). */
const REVALIDATE_DEFAULT = 300; // 5분 — 목록·카테고리·태그·홈·테마
const REVALIDATE_RANKING = 300; // 랭킹 5분

/** 빈 값/undefined 를 떨궈 쿼리스트링을 만든다. 값은 String() 변환. */
function buildQuery(params: object): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    sp.set(key, String(value));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

// ── 글 목록 (§4.1) ─────────────────────────────────────────────

/** GET /api/posts 필터·정렬·페이징 파라미터. (백엔드 PostController.list) */
export interface PostListParams {
  category?: string;
  type?: "ARTICLE" | "REVIEW";
  tag?: string;
  sort?: "latest" | "popular" | "title" | "rating";
  /** 0-base. */
  page?: number;
  /** 기본 20, 최대 50(서버 클램프). */
  size?: number;
}

/**
 * 글 목록 — 페이징 래퍼 반환. 태그 'posts'(목록계 공통).
 * 미존재 category/tag 필터는 빈 목록 200(에러 아님).
 */
export function getPosts(
  params: PostListParams = {},
  opts: ApiFetchOptions = {},
): Promise<PageResponse<PostSummary>> {
  return apiGet<PageResponse<PostSummary>>(`/api/posts${buildQuery(params)}`, {
    tags: ["posts"],
    revalidate: REVALIDATE_DEFAULT,
    ...opts,
  });
}

// ── 글 상세 (§4.2) ─────────────────────────────────────────────

/**
 * 글 상세 — PUBLISHED 만. 404(POST_NOT_FOUND)는 null 로 반환해 호출측이
 * 옛 slug 리다이렉트 폴백(T3.12)으로 분기할 수 있게 한다. 그 외 비-2xx 는 throw.
 * 태그 'post:{slug}' + 'posts'(목록 무효화에 함께 묶임).
 */
export async function getPost(
  slug: string,
  opts: ApiFetchOptions = {},
): Promise<PostDetail | null> {
  try {
    return await apiGet<PostDetail>(`/api/posts/${encodeURIComponent(slug)}`, {
      tags: [`post:${slug}`, "posts"],
      revalidate: REVALIDATE_DEFAULT,
      ...opts,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

// ── 인기 랭킹 (§4.4) ───────────────────────────────────────────

export interface RankingParams {
  /** 1~12(범위 밖 422). */
  limit?: number;
  /** 카테고리 slug 필터(선택). */
  category?: string;
}

/**
 * 인기 랭킹 — view_count DESC, PUBLISHED 만. 비페이징 래퍼.
 * 태그 'posts'(목록계) + 시간기반 5분 fallback.
 */
export function getRanking(
  params: RankingParams = {},
  opts: ApiFetchOptions = {},
): Promise<ContentResponse<PostSummary>> {
  return apiGet<ContentResponse<PostSummary>>(
    `/api/posts/ranking${buildQuery(params)}`,
    {
      tags: ["posts"],
      revalidate: REVALIDATE_RANKING,
      ...opts,
    },
  );
}

// ── 카테고리 (§4.5) ────────────────────────────────────────────

/** 전체 카테고리 — sort_order·id 정렬, 비페이징 래퍼. 태그 'category:all'. */
export function getCategories(
  opts: ApiFetchOptions = {},
): Promise<ContentResponse<CategoryDto>> {
  return apiGet<ContentResponse<CategoryDto>>(`/api/categories`, {
    tags: ["category:all"],
    revalidate: REVALIDATE_DEFAULT,
    ...opts,
  });
}

// ── 리뷰 카테고리 (M22) ────────────────────────────────────────

/**
 * 발행된 리뷰를 가진 카테고리만 — 리뷰 허브 탭 데이터(M22). 비페이징 래퍼.
 * 리뷰 발행/회수 시 무효화되도록 'posts'(리뷰=글 유형 REVIEW)·'category:all'(카테고리 변경) 태그로 묶는다.
 */
export function getReviewCategories(
  opts: ApiFetchOptions = {},
): Promise<ContentResponse<CategoryDto>> {
  return apiGet<ContentResponse<CategoryDto>>(`/api/reviews/categories`, {
    tags: ["posts", "category:all"],
    revalidate: REVALIDATE_DEFAULT,
    ...opts,
  });
}

// ── 인기 태그 (§4.9) ───────────────────────────────────────────

export interface TagListParams {
  /** popular(기본, postCount DESC) | name. */
  sort?: "popular" | "name";
  /** 기본 20, 최대 50. */
  limit?: number;
}

/** 인기 태그 — 발행글 0건 태그 제외. 비페이징 래퍼. 태그 'tag:all'. */
export function getTags(
  params: TagListParams = {},
  opts: ApiFetchOptions = {},
): Promise<ContentResponse<TagWithCountDto>> {
  return apiGet<ContentResponse<TagWithCountDto>>(
    `/api/tags${buildQuery(params)}`,
    {
      tags: ["tag:all"],
      revalidate: REVALIDATE_DEFAULT,
      ...opts,
    },
  );
}

// ── 홈 레이아웃 (§4.7) ─────────────────────────────────────────

/** 홈 블록 구성 — enabled=false·기간 밖 ad 블록도 포함(필터는 프론트). 태그 'home-layout'. */
export function getHomeLayout(
  opts: ApiFetchOptions = {},
): Promise<HomeLayoutDto> {
  return apiGet<HomeLayoutDto>(`/api/home-layout`, {
    tags: ["home-layout"],
    revalidate: REVALIDATE_DEFAULT,
    ...opts,
  });
}

// ── 테마 (§4.8) ────────────────────────────────────────────────

/** 사이트 테마 토큰 — catColors 는 category.color 파생(X-2). 태그 'theme'. */
export function getTheme(opts: ApiFetchOptions = {}): Promise<ThemeConfigDto> {
  return apiGet<ThemeConfigDto>(`/api/theme`, {
    tags: ["theme"],
    revalidate: REVALIDATE_DEFAULT,
    ...opts,
  });
}

// ── 공개 사이트 설정 (§5.6 공개 대응) ──────────────────────────

/**
 * 공개 사이트 설정 — 메타·애널리틱스·스크립트·AdSense·ads.txt(공개 head/body 주입용).
 * 설정 변경 시 백엔드가 사이트 전체를 무효화하므로(settings-saved) 'settings' 태그로 묶고
 * 시간기반 fallback(5분)을 둔다. 노출 키만 담는 PublicSettingsDto.
 */
export function getPublicSettings(
  opts: ApiFetchOptions = {},
): Promise<PublicSettingsDto> {
  return apiGet<PublicSettingsDto>(`/api/settings`, {
    tags: ["settings"],
    revalidate: REVALIDATE_DEFAULT,
    ...opts,
  });
}

// ── 푸터 하이브리드 CMS (M20.3) ────────────────────────────────

/**
 * 공개 푸터 메뉴 — DB 그룹 구조([{title,links:[{label,href}]}]). 순서는 백엔드 정렬.
 * 푸터/페이지 변경 시 백엔드가 'footer' 태그를 무효화하고, 시간기반 fallback(5분)도 둔다.
 * fetch 실패·빈 응답은 호출측(layout)이 .catch 로 흡수해 기존 하드코딩 폴백으로 degrade.
 */
export function getFooter(
  opts: ApiFetchOptions = {},
): Promise<PublicFooterGroup[]> {
  return apiGet<PublicFooterGroup[]>(`/api/footer`, {
    tags: ["footer"],
    revalidate: REVALIDATE_DEFAULT,
    ...opts,
  });
}

/**
 * 동적 커스텀 페이지 — {slug,title,body}. body 는 백엔드 1차 살균 HTML(라우트가 ProseBody 2차 살균).
 * 미존재·미발행은 404 → null 로 반환해 라우트가 notFound() 처리(상세 404 폴백과 동형).
 * 태그 'page:{slug}'(해당 페이지 무효화에 묶임) + 시간기반 5분 fallback.
 */
export async function getPage(
  slug: string,
  opts: ApiFetchOptions = {},
): Promise<PublicPage | null> {
  try {
    return await apiGet<PublicPage>(`/api/pages/${encodeURIComponent(slug)}`, {
      tags: [`page:${slug}`, "footer"],
      revalidate: REVALIDATE_DEFAULT,
      ...opts,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

// ── slug 리다이렉트 (§4.10) ────────────────────────────────────

/**
 * 옛 slug → 현재 slug. 매핑 없음·대상 비공개는 404 → null 반환(상세 404 폴백 시에만 호출).
 * 매핑은 사실상 불변이라 장기 캐시. 태그 'post:{oldSlug}'(해당 글 무효화에 묶임).
 */
export async function getRedirect(
  oldSlug: string,
  opts: ApiFetchOptions = {},
): Promise<RedirectResultDto | null> {
  try {
    return await apiGet<RedirectResultDto>(
      `/api/redirects/${encodeURIComponent(oldSlug)}`,
      {
        tags: [`post:${oldSlug}`],
        revalidate: REVALIDATE_DEFAULT,
        ...opts,
      },
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

// ── 검색 (§4.6) ────────────────────────────────────────────────

/**
 * 검색 — title·body ILIKE + tag 필터. q·tag 중 최소 하나 필수(둘 다 없으면 백엔드 422).
 * **동적 렌더**(캐시 제외, api-spec §4.6·9.3) — no-store 강제, 캐시 태그 미부여.
 * /search 라우트가 force-dynamic 으로 호출하므로 서버 SSR 경로(INTERNAL_API_BASE)다.
 */
export function getSearch(
  params: SearchParams = {},
  opts: ApiFetchOptions = {},
): Promise<PageResponse<PostSummary>> {
  return apiGet<PageResponse<PostSummary>>(`/api/search${buildQuery(params)}`, {
    noStore: true,
    ...opts,
  });
}

// ── 프리뷰 (§4.11) ─────────────────────────────────────────────

/**
 * 프리뷰 토큰 조회 — DRAFT 포함 단일 글 상세(PostDetail). 유효 토큰 자체가 자격(X-16).
 * **no-store**(Cache-Control: no-store, 캐시 태그 미부여) — 토큰은 단기 수명.
 * 404(POST_NOT_FOUND)/401(만료·서명불일치) 등은 null 로 반환해 라우트가 notFound 처리.
 * robotsIndex 는 백엔드가 false 강제하지만, 라우트도 metadata 로 noindex 를 이중 보장한다.
 */
export async function getPreview(
  token: string,
  opts: ApiFetchOptions = {},
): Promise<PostDetail | null> {
  try {
    return await apiGet<PostDetail>(
      `/api/posts/preview/${encodeURIComponent(token)}`,
      { noStore: true, ...opts },
    );
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 401)) {
      return null;
    }
    throw err;
  }
}
