/*
 * 공개 영역 정적 상수 (T3.3 — 푸터 사업자정보·브랜드·고정 링크).
 *
 * 사업자 정보는 X-30 결정에 따라 프론트 하드코딩한다(DB 미보관).
 * 아래 값은 placeholder 이며, 실값 반영은 T4.9(M4)에서 진행한다.
 * 레퍼런스 index.html 푸터 마크업(footer-biz·legal·social)을 단일 소스로 추린다.
 */

/** 사이트 브랜드 — 헤더/푸터 brand 마크 공용. */
export const SITE_BRAND = {
  /** 마크 글자(.brand .mark). */
  mark: "W",
  /** 굵게 처리할 앞부분/뒷부분 — "와우" + "<b>인포</b>". */
  namePrefix: "와우",
  nameSuffix: "인포",
  /** 전체 표기(메타·aria 용). */
  full: "와우인포",
} as const;

/** 푸터 브랜드 소개문(footer-brand p). */
export const SITE_TAGLINE =
  "자동차와 IT 기기의 새로운 소식, 그리고 솔직한 리뷰. 와우인포는 매일 가장 빠르고 깊이 있는 이야기를 전합니다.";

/** SNS 링크 — 실제 URL 은 placeholder("#"). aria-label 로 식별. */
export const SOCIAL_LINKS: { label: string; href: string; icon: "x" | "youtube" | "instagram" }[] = [
  { label: "X", href: "#", icon: "x" },
  { label: "YouTube", href: "#", icon: "youtube" },
  { label: "Instagram", href: "#", icon: "instagram" },
];

/** 푸터 "회사" 컬럼. */
export const FOOTER_COMPANY_LINKS: { label: string; href: string }[] = [
  { label: "사이트 소개", href: "/about" },
  { label: "문의하기", href: "/contact" },
];

/** 푸터 "이용 안내" 컬럼. */
export const FOOTER_LEGAL_LINKS: { label: string; href: string; emphasis?: boolean }[] = [
  { label: "이용약관", href: "/terms" },
  { label: "개인정보처리방침", href: "/privacy", emphasis: true },
  { label: "제휴 표시 안내", href: "/affiliate" },
];

/** 하단 바 반복 법적 링크. */
export const FOOTER_BOTTOM_LINKS: { label: string; href: string }[] = [
  { label: "이용약관", href: "/terms" },
  { label: "개인정보처리방침", href: "/privacy" },
  { label: "문의하기", href: "/contact" },
];

/** 저작권 문구. */
export const COPYRIGHT = "© 2026 와우인포. All rights reserved.";

/**
 * 사업자 정보(footer-biz) — 임의 운영 placeholder (T4.9 실값 반영).
 * 실제 사업자 등록 후 대표명·등록번호·신고번호·주소를 교체할 것.
 * 대표·사업자등록번호·통신판매업신고·청소년보호책임자·주소 순.
 */
export const BUSINESS_INFO =
  "와우인포 | 대표 강동훈 | 사업자등록번호 000-00-00000 | 통신판매업신고 2026-서울강남-00000 | 청소년보호책임자 강편집 | 서울특별시 강남구 테헤란로 427, 8층 | 문의: contact@wowinfo.example | 본 사이트의 콘텐츠는 저작권법의 보호를 받습니다.";

/** 헤더 검색 placeholder. */
export const SEARCH_PLACEHOLDER = "자동차, 리뷰, 기사 검색…";
