/*
 * 0.5 단위 별점 표시 (screen-spec §4.4 — verdict-stars).
 *
 * 점수(0~5, 0.5 단위 문자열/숫자)를 받아 채움별 ★ · 반칸 ½ · 빈별 ☆ 로 렌더한다.
 * 레퍼런스 review.html 의 "★★★★½" 표현을 데이터 기반으로 재현한다.
 * .verdict-stars 가 accent 색·letter-spacing 을 입힌다(globals.css).
 */

/** 점수 → 5칸 별 문자열. 0.25~0.74 구간은 반칸(½)으로 반올림. */
export function starString(score: number): string {
  const clamped = Math.max(0, Math.min(5, score));
  const full = Math.floor(clamped);
  const frac = clamped - full;
  const half = frac >= 0.25 && frac < 0.75 ? 1 : 0;
  // 0.75 이상은 다음 정수로 올림.
  const roundedFull = frac >= 0.75 ? full + 1 : full;
  const empty = 5 - roundedFull - half;
  return "★".repeat(roundedFull) + (half ? "½" : "") + "☆".repeat(Math.max(0, empty));
}

/** verdict 총평용 별 표시. score 는 문자열(BigDecimal) → Number 파생. */
export function Stars({ score }: { score: string | number }) {
  const n = typeof score === "number" ? score : Number(score);
  if (Number.isNaN(n)) return null;
  return <div className="verdict-stars">{starString(n)}</div>;
}
