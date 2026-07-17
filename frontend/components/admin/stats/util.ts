/*
 * 통계 화면 공통 유틸 (M26). 순수 함수·상수만(JSX 없음).
 * 색은 admin.css 의 --src-* 토큰(다크 대응)을 var() 로 참조 — 새 팔레트 금지(§8).
 */

import type { Granularity, ReferrerSource, TimeseriesBucket } from "@/lib/admin/stats";

/** source 5종 표시 메타(§1.6). 렌더 순서 = enum 선언 순. */
export interface SourceMeta {
  key: ReferrerSource;
  label: string;
  /** 툴팁·안내용 설명. */
  desc: string;
  /** admin.css --src-* 토큰 이름. */
  cssVar: string;
}

export const SOURCE_META: SourceMeta[] = [
  { key: "SEARCH", label: "검색", desc: "구글·네이버 등 검색 결과에서 클릭", cssVar: "--src-search" },
  { key: "SOCIAL", label: "소셜", desc: "인스타·X·페북·카페 등에서 클릭", cssVar: "--src-social" },
  { key: "REFERRAL", label: "외부 링크", desc: "커뮤니티·뉴스·다른 블로그 링크에서 클릭", cssVar: "--src-referral" },
  { key: "DIRECT", label: "직접", desc: "주소 직접 입력·북마크·카톡 등(출처 없음)", cssVar: "--src-direct" },
  { key: "INTERNAL", label: "내부 이동", desc: "우리 사이트 안에서 다른 글로 이동", cssVar: "--src-internal" },
];

const SOURCE_BY_KEY: Record<ReferrerSource, SourceMeta> = SOURCE_META.reduce(
  (acc, s) => {
    acc[s.key] = s;
    return acc;
  },
  {} as Record<ReferrerSource, SourceMeta>,
);

/** source 키 → css var() 문자열. */
export function srcColor(key: ReferrerSource): string {
  return `var(${SOURCE_BY_KEY[key]?.cssVar ?? "--neutral"})`;
}

/** source 키 → 라벨. */
export function srcLabel(key: ReferrerSource): string {
  return SOURCE_BY_KEY[key]?.label ?? key;
}

/** 괄호 호스트 3종(§1.7) 라벨. 일반 도메인은 그대로. */
const BRACKET_LABEL: Record<string, string> = {
  "(direct)": "직접 유입",
  "(internal)": "내부 이동",
  "(other)": "기타",
};

export function isBracketHost(host: string): boolean {
  return host.charAt(0) === "(";
}

export function hostLabel(host: string): string {
  return BRACKET_LABEL[host] ?? host;
}

/* ---------- 숫자 포맷 ---------- */

/** 정수 콤마 그룹핑. */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** 퍼센트 1자리 표시(트레일링 0 유지). */
export function pct1(n: number): string {
  return n.toFixed(1);
}

/** 축 눈금용 축약(1.2k). */
export function shortNum(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
  return `${Math.round(v)}`;
}

/** 차트 y축 상한을 보기 좋은 값으로 올림. */
export function niceMax(v: number): number {
  if (v <= 0) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nf * p;
}

/* ---------- 날짜(로컬, YYYY-MM-DD 문자열) ---------- */

const MS_DAY = 86400000;

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** Date → 로컬 YYYY-MM-DD. */
export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** YYYY-MM-DD → 로컬 자정 Date. */
export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** 오늘(로컬) YYYY-MM-DD. */
export function todayISO(): string {
  return toISO(new Date());
}

/** iso 에 n일 더한 YYYY-MM-DD. */
export function addDaysISO(iso: string, n: number): string {
  return toISO(new Date(fromISO(iso).getTime() + n * MS_DAY));
}

/** 두 날짜 사이 일수(a→b, 정수). */
export function daysBetween(a: string, b: string): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / MS_DAY);
}

/** [from, to] 포함 일수. */
export function spanDays(from: string, to: string): number {
  return daysBetween(from, to) + 1;
}

/** 프리셋(최근 N일) 범위 — to=오늘, from=오늘-(N-1). */
export function presetRange(days: number): { from: string; to: string } {
  const to = todayISO();
  return { from: addDaysISO(to, -(days - 1)), to };
}

/* ---------- 단위(granularity) 활성 규칙(§4-1) ---------- */

/** day 항상 / week 14일↑ / month 60일↑. */
export function granEnabled(g: Granularity, from: string, to: string): boolean {
  const s = spanDays(from, to);
  if (g === "day") return true;
  if (g === "week") return s >= 14;
  return s >= 60; // month
}

/** 현재 기간에서 활성인 가장 큰 단위(폴백용). */
export function largestEnabledGran(from: string, to: string): Granularity {
  if (granEnabled("month", from, to)) return "month";
  if (granEnabled("week", from, to)) return "week";
  return "day";
}

/** 비활성 사유 툴팁. */
export function granDisabledReason(g: Granularity): string {
  if (g === "week") return "기간이 짧아 주 단위로 볼 수 없습니다 (14일 이상 필요)";
  if (g === "month") return "기간이 짧아 월 단위로 볼 수 없습니다 (60일 이상 필요)";
  return "";
}

/** 단위 한글 라벨. */
export function granLabel(g: Granularity): string {
  return g === "day" ? "일별" : g === "week" ? "주별" : "월별";
}

/* ---------- 버킷 라벨/툴팁 ---------- */

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

function koDate(d: Date): string {
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** x축 라벨(단위별 축약). */
export function bucketAxisLabel(bucket: string, g: Granularity): string {
  const d = fromISO(bucket);
  if (g === "month") return `${d.getMonth() + 1}월`;
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

/** 툴팁 날짜(단위별 상세). */
export function bucketTipLabel(bucket: string, g: Granularity): string {
  const d = fromISO(bucket);
  if (g === "month") return `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
  if (g === "week") {
    const end = new Date(d.getTime() + 6 * MS_DAY);
    return `${koDate(d)} ~ ${koDate(end)} 주`;
  }
  return `${koDate(d)} (${WEEKDAY[d.getDay()]})`;
}

/** publishedAt(ISO) → YYYY-MM-DD(드로어 메타). */
export function publishedDate(iso: string | null): string {
  if (!iso) return "";
  return toISO(new Date(iso));
}

/* ---------- source 맵 → 정렬된 존재 키 목록 ---------- */

/** 맵에 존재하는 source 키만 enum 순으로. (referrers 는 4↔5개 가변) */
export function presentSources(sources: { [k: string]: number | undefined }): ReferrerSource[] {
  return SOURCE_META.filter((s) => sources[s.key] !== undefined).map((s) => s.key);
}

/** 시계열 합계. */
export function sumBuckets(buckets: TimeseriesBucket[]): number {
  return buckets.reduce((a, b) => a + b.views, 0);
}
