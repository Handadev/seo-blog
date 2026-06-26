/*
 * 대시보드·목록 공통 포맷 헬퍼 (M6 — T6.18). 이 두 화면 전용.
 */

/** 숫자 천단위 콤마. null/undefined → "—". */
export function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("ko-KR");
}

/** ISO-8601(UTC) → "MM-DD". null → "—". */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}-${dd}`;
}

/** ISO-8601(UTC) → "YYYY-MM-DD HH:mm"(로컬 시각). null → "—". */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

/** 상대 시간("3시간 전" 등). 미래/오류는 fmtDate 폴백. */
export function fmtRelative(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const diff = Date.now() - d.getTime();
  if (diff < 0) return fmtDate(iso);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "방금 전";
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day === 1) return "어제";
  if (day < 7) return `${day}일 전`;
  return fmtDate(iso);
}

/** 카테고리 color 토큰 기반 칩/썸네일 클래스 추정.
 *  레퍼런스는 auto/it/review 세 톤만 정의 — 카테고리 slug 로 매핑하되
 *  미지정은 톤 클래스 없이(기본 surface) 둔다. */
export function thumbTone(slug: string): "auto" | "it" | "review" | "" {
  if (slug.includes("car") || slug.includes("auto") || slug === "ev") return "auto";
  if (slug.includes("it") || slug.includes("tech")) return "it";
  if (slug.includes("review")) return "review";
  return "";
}
