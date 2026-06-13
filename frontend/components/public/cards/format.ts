/*
 * 카드 표시용 포맷 헬퍼 (공유 카드 전용).
 *
 * 모든 시간은 백엔드가 ISO-8601 UTC 문자열로 준다(types.ts 주석). 점수(score/overallScore)는
 * BigDecimal → string 이라 표시 전 Number() 로 다룬다.
 */

/** "n시간 전 / n일 전 / YYYY.MM.DD" 상대 시각. 미래/파싱실패는 빈 문자열. */
export function relativeTime(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const diffMs = Date.now() - t;
  if (diffMs < 0) return formatDate(iso);

  const min = Math.floor(diffMs / 60000);
  if (min < 1) return "방금 전";
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day === 1) return "어제";
  if (day < 7) return `${day}일 전`;
  return formatDate(iso);
}

/** "YYYY.MM.DD" — KST 기준. */
export function formatDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t);
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")}`;
}

/** "읽는 데 n분" — 0 이하면 빈 문자열. */
export function readingTime(minutes: number): string {
  return minutes > 0 ? `읽는 데 ${minutes}분` : "";
}

/** "★ 4.5" 별점 표기. null/파싱실패는 빈 문자열. */
export function ratingLabel(score: string | null): string {
  if (!score) return "";
  const n = Number(score);
  if (Number.isNaN(n)) return "";
  // 정수면 .0 제거, 그 외 한 자리.
  const text = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `★ ${text}`;
}
