/*
 * 관리자 통계 API (M26 — T26.7, design-brief-m26-stats.md §1). 권한 SUPER_ADMIN(백엔드/프록시 강제).
 * 전 엔드포인트 GET · no-store(adminFetch 기본) · credentials:include(client.ts).
 *
 * 배럴(lib/admin/index.ts) 경합을 피하려고 통계 화면은 이 파일을 직접 import 한다(M7-FE-1):
 *   import { getStatsSummary, type StatsSummary } from "@/lib/admin/stats";
 *
 * 응답 타입은 백엔드 DTO(com.wowinfo.web.dto.admin.stats.*)와 1:1로 맞춘다. 특히:
 *  - deltaPct 는 number | null (이전 기간 0 → 정의 불가. 단 둘 다 0 이면 0)
 *  - referrers.sources 는 응답에 있는 source 키만 포함(includeInternal=false 면 INTERNAL 부재 — 0 아님)
 *  - LocalDate 는 "YYYY-MM-DD" 문자열, publishedAt(OffsetDateTime)은 ISO-8601 문자열
 */

import { adminFetch } from "./client";

/** 집계 단위 화이트리스트(백엔드 GRANULARITY 와 정합). */
export type Granularity = "day" | "week" | "month";

/** 유입 성격 5종(ReferrerSource enum). map 키로 문자열 그대로 온다. */
export type ReferrerSource =
  | "SEARCH"
  | "SOCIAL"
  | "REFERRAL"
  | "DIRECT"
  | "INTERNAL";

/** 글별 랭킹 정렬 키(백엔드 postsOrderBy 화이트리스트). 방향은 백엔드 고정(views·recent DESC / title ASC). */
export type PostSort = "views" | "title" | "recent";

/**
 * source→조회수 맵. **응답에 있는 키만 존재**할 수 있다 —
 * referrers(includeInternal=false)는 INTERNAL 키 자체가 없다(0 아님). posts/postDetail 은 5종 0-채움.
 */
export type SourceMap = Partial<Record<ReferrerSource, number>>;

/** GET /api/admin/stats/summary */
export interface StatsSummary {
  from: string;
  to: string;
  views: number;
  prevViews: number;
  /** 증감률(%). prevViews=0 이면 null(정의 불가). 둘 다 0 이면 0. */
  deltaPct: number | null;
  dailyAvg: number;
  /** 기간 내 SEARCH 비중(%). views=0 이면 0. */
  searchShare: number;
  /** 전체 누적(기간 합계와 불일치). */
  totalViewsAllTime: number;
  /** 일별 통계 집계 시작일. 데이터 없으면 null. */
  statsSince: string | null;
}

/** 시계열 한 점(0-채움 포함). */
export interface TimeseriesBucket {
  bucket: string;
  views: number;
}

/** GET /api/admin/stats/timeseries */
export interface StatsTimeseries {
  granularity: string;
  buckets: TimeseriesBucket[];
  prevBuckets: TimeseriesBucket[];
}

/** 글별 랭킹 한 행. sources 는 5종 0-채움(enum 순). */
export interface PostStatItem {
  postId: number;
  title: string;
  slug: string;
  categoryName: string | null;
  views: number;
  /** 기간 내 전체 조회수 대비 비중(%). */
  share: number;
  sources: SourceMap;
}

/** GET /api/admin/stats/posts */
export interface StatsPostsResponse {
  page: number;
  size: number;
  total: number;
  items: PostStatItem[];
}

/** 유입 호스트 한 행. host 는 도메인 또는 괄호 버킷((direct)·(internal)·(other)). */
export interface HostStat {
  host: string;
  source: ReferrerSource;
  views: number;
  /** 필터 적용 후 총 조회수 대비 비중(%). */
  share: number;
}

/** GET /api/admin/stats/referrers */
export interface StatsReferrers {
  sources: SourceMap;
  hosts: HostStat[];
}

/** GET /api/admin/stats/posts/{id} */
export interface PostStatDetail {
  postId: number;
  title: string;
  slug: string;
  categoryName: string | null;
  /** ISO-8601(OffsetDateTime). null 가능. */
  publishedAt: string | null;
  totalViewsAllTime: number;
  views: number;
  buckets: TimeseriesBucket[];
  sources: SourceMap;
}

/** undefined 파라미터는 생략하는 쿼리스트링 빌더. */
function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** 요약 카드 4장. */
export function getStatsSummary(from: string, to: string): Promise<StatsSummary> {
  return adminFetch<StatsSummary>(`/api/admin/stats/summary${qs({ from, to })}`);
}

/** 조회수 추이(현재+이전 기간 비교선). */
export function getStatsTimeseries(
  from: string,
  to: string,
  granularity: Granularity,
): Promise<StatsTimeseries> {
  return adminFetch<StatsTimeseries>(
    `/api/admin/stats/timeseries${qs({ from, to, granularity })}`,
  );
}

/** 글별 랭킹(페이징·정렬). page 0-base, size 기본 20(백엔드 1~50 클램프). */
export function getStatsPosts(
  from: string,
  to: string,
  page: number,
  size: number,
  sort: PostSort,
): Promise<StatsPostsResponse> {
  return adminFetch<StatsPostsResponse>(
    `/api/admin/stats/posts${qs({ from, to, page, size, sort })}`,
  );
}

/** 개별 글 상세(드로어). */
export function getStatsPostDetail(
  id: number,
  from: string,
  to: string,
  granularity: Granularity,
): Promise<PostStatDetail> {
  return adminFetch<PostStatDetail>(
    `/api/admin/stats/posts/${id}${qs({ from, to, granularity })}`,
  );
}

/** 유입 사이트·성격. includeInternal=false(기본)면 INTERNAL 부재. */
export function getStatsReferrers(
  from: string,
  to: string,
  includeInternal: boolean,
): Promise<StatsReferrers> {
  return adminFetch<StatsReferrers>(
    `/api/admin/stats/referrers${qs({ from, to, includeInternal })}`,
  );
}
