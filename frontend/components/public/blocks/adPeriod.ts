/*
 * ad 블록 게재 기간 판정 (Q-API-3 — 렌더 시점, KST 경계).
 *
 * home-layout 은 enabled=false·기간 밖 ad 블록도 모두 반환한다. 노출 판정은 프론트가
 * "렌더 시점"의 KST 날짜로 한다(start ≤ today ≤ end, 둘 다 inclusive). start/end 는
 * YYYY-MM-DD(KST). 시간기반 ISR(5분)이라 경계는 최대 revalidate 주기만큼 지연될 수 있다.
 */

/** 렌더 시점의 KST 오늘 날짜를 "YYYY-MM-DD" 로 반환. */
export function todayKst(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  // en-CA → YYYY-MM-DD 순서.
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * start/end(YYYY-MM-DD, KST, inclusive) 기준으로 오늘 게재 대상인지.
 * 빈 경계는 무제한(미지정 start=과거 무한, end=미래 무한). 사전식 비교로 충분(동일 포맷).
 */
export function isAdActive(
  start: string | undefined,
  end: string | undefined,
  today: string = todayKst(),
): boolean {
  if (start && today < start) return false;
  if (end && today > end) return false;
  return true;
}
