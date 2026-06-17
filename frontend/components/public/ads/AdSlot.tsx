/*
 * 광고 슬롯 6종 + Taboola (screen-spec §3.6).
 *
 * M20.1(#10): 실광고 설정 전까지 더미 placeholder 를 공개 전 페이지에서 미노출한다.
 * 각 export 는 호환을 위해 시그니처를 유지하되 **null 을 렌더**한다(호출부 제거 누락 대비
 * 이중 안전망). 직접판매 광고(홈빌더 ad 블록 = AdBlock)는 AdSlot 이 아니라 별도 컴포넌트이며
 * 이 변경의 영향을 받지 않는다.
 *
 * 레이아웃 공백(빈 ad-rail·사이드바 빈칸·리더보드 wrap·sticky 하단)은 호출측(layout.tsx·
 * page.tsx·HomeSidebar.tsx·category 페이지)에서 빈 래퍼를 제거해 정리한다.
 *
 * 실광고 코드(site_setting 주입, 14장) 도입 시 이 placeholder 들을 실 슬롯으로 되살린다.
 */

/* eslint-disable @typescript-eslint/no-unused-vars */
interface AdProps {
  label?: string;
  net?: string;
  size?: string;
  className?: string;
}

/** 헤더 하단 리더보드 — 미노출(M20.1). */
export function AdLeaderboard(_props?: Partial<AdProps>) {
  return null;
}

/** 좌측 레일 스카이스크래퍼 — 미노출(M20.1). */
export function AdSkyscraper(_props?: Partial<AdProps>) {
  return null;
}

/** 피드/본문 중간 인라인 — 미노출(M20.1). */
export function AdInline(_props?: Partial<AdProps>) {
  return null;
}

/** 사이드바 사각형 박스 — 미노출(M20.1). */
export function AdBox(_props?: Partial<AdProps>) {
  return null;
}

/** 사이드바 하프페이지 — 미노출(M20.1). */
export function AdHalfpage(_props?: Partial<AdProps>) {
  return null;
}

/** 모바일 하단 sticky 앵커 — 미노출(M20.1). */
export function AdStickyFoot(_props?: Partial<AdProps>) {
  return null;
}

/** Taboola 추천 위젯 — 미노출(M20.1). */
export function TaboolaWidget() {
  return null;
}
