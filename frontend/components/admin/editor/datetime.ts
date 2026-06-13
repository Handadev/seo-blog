/*
 * KST ↔ UTC 변환 (M6 — T6.20, screen-spec §5.4.3 — 예약 발행 datetime-local).
 *
 * <input type="datetime-local"> 은 타임존 없는 로컬 벽시계 문자열("2026-06-12T09:00")을 준다.
 * 운영 기준 시간대는 KST(UTC+9)이므로, 입력값을 KST 로 해석해 UTC ISO-8601 로 변환해 전송하고,
 * 편집 로드 시 백엔드의 UTC ISO 를 다시 KST 벽시계 문자열로 되돌려 input value 에 채운다.
 *
 * 브라우저 로컬 타임존에 의존하지 않도록 +09:00 오프셋을 명시적으로 계산한다.
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * datetime-local 값(KST 벽시계, "YYYY-MM-DDTHH:mm") → UTC ISO-8601 문자열.
 * 빈 값이면 undefined(예약 해제 = 즉시).
 */
export function kstLocalToUtcIso(local: string): string | undefined {
  if (!local) return undefined;
  // "YYYY-MM-DDTHH:mm"(초 없을 수 있음)을 KST 로 보고 UTC epoch 계산.
  const [datePart, timePart = "00:00"] = local.split("T");
  const [y, mo, d] = datePart.split("-").map(Number);
  const [h, mi] = timePart.split(":").map(Number);
  if ([y, mo, d, h, mi].some((n) => Number.isNaN(n))) return undefined;
  // 입력을 KST 로 해석 → UTC epoch = KST 벽시계를 UTC 로 만든 값 - 9h.
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  return new Date(asUtc - KST_OFFSET_MS).toISOString();
}

/**
 * UTC ISO-8601 → datetime-local 값(KST 벽시계, "YYYY-MM-DDTHH:mm").
 * null/빈 값이면 "".
 */
export function utcIsoToKstLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const kst = new Date(ms + KST_OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  // getUTC* 로 읽어야 오프셋을 더한 KST 벽시계를 그대로 얻는다.
  return (
    `${kst.getUTCFullYear()}-${p(kst.getUTCMonth() + 1)}-${p(kst.getUTCDate())}` +
    `T${p(kst.getUTCHours())}:${p(kst.getUTCMinutes())}`
  );
}

/** "2026년 6월 12일 오전 9:00" 형태의 한국어 표기(발행 확인 모달용). KST 기준. */
export function formatKstHuman(local: string): string {
  if (!local) return "";
  const [datePart, timePart = "00:00"] = local.split("T");
  const [y, mo, d] = datePart.split("-").map(Number);
  const [h, mi] = timePart.split(":").map(Number);
  if ([y, mo, d, h, mi].some((n) => Number.isNaN(n))) return "";
  const ampm = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = mi === 0 ? "" : ` ${String(mi).padStart(2, "0")}분`;
  return `${y}년 ${mo}월 ${d}일 ${ampm} ${h12}시${mm}`;
}

/** datetime-local(KST 벽시계)이 현재보다 미래인지 — 미래면 예약(SCHEDULED). */
export function isFutureKst(local: string): boolean {
  const iso = kstLocalToUtcIso(local);
  if (!iso) return false;
  return Date.parse(iso) > Date.now();
}
