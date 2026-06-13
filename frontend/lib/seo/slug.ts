/*
 * slug 파라미터 디코드 헬퍼 (M4 — 한글 slug 이중 인코딩 차단).
 *
 * Next 16 에서 page 본문은 params.slug 를 인코딩된 raw(%EC...)로,
 * generateMetadata 는 디코드된 평문(애플..)으로 받는다(비대칭). 라우트 boundary 에서
 * 한 번 디코드해 평문으로 통일하면, lib/api.ts 의 encodeURIComponent/URLSearchParams 가
 * 정확히 1회만 인코딩한다(현재 계약 유지 — lib/api.ts 는 평문 입력 전제).
 * 이미 디코드된 한글/ASCII 에 idempotent(안전), 잘못된 % 시퀀스는 raw 반환.
 */
export function decodeSlugParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
