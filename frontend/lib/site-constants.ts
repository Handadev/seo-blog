/*
 * 공개 영역 정적 상수 (T3.3 — 푸터 브랜드·고정 링크).
 *
 * M9: 사업자 정보는 X-30 의 프론트 하드코딩을 폐기하고 DB(settings.businessInfo)로 동적화한다.
 * 아래 BUSINESS_INFO·COPYRIGHT 동적 헬퍼(formatBusinessInfo·copyrightOf)가 단일 소스다.
 * 브랜드명·로고는 lib/site.ts(getSiteBranding) 가, 사이트명 외 정적값(태그라인·링크)은 여기가 담당.
 */

import type { PublicBusinessInfo } from "./types";

/** 푸터 브랜드 소개문(footer-brand p). 브랜드명과 독립인 사이트 소개 — 정적. */
export const SITE_TAGLINE =
  "자동차와 IT 기기의 새로운 소식, 그리고 솔직한 리뷰. 매일 가장 빠르고 깊이 있는 이야기를 전합니다.";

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

/** 저작권 문구 — M9: 사이트명 동적. © {연도} {사이트명}. All rights reserved. */
export function copyrightOf(siteName: string): string {
  const year = new Date().getFullYear();
  return `© ${year} ${siteName}. All rights reserved.`;
}

/**
 * 사업자 정보(footer-biz) 동적 조립 (M9.2) — settings.businessInfo 기반.
 * 선택 필드(통신판매업신고·전화·개인정보보호책임자)는 미입력 시 생략. fetch·미설정 시 null →
 * 호출측이 표기 생략(푸터는 사업자 줄 없이 렌더). 대표·등록번호·신고번호·책임자·주소·문의 순.
 */
export function formatBusinessInfo(biz: PublicBusinessInfo | null): string | null {
  if (!biz) return null;
  const parts: string[] = [];
  if (biz.companyName) parts.push(biz.companyName);
  if (biz.ceo) parts.push(`대표 ${biz.ceo}`);
  if (biz.bizRegNo) parts.push(`사업자등록번호 ${biz.bizRegNo}`);
  if (biz.mailOrderNo) parts.push(`통신판매업신고 ${biz.mailOrderNo}`);
  if (biz.privacyOfficer) parts.push(`개인정보보호책임자 ${biz.privacyOfficer}`);
  if (biz.address) parts.push(biz.address);
  if (biz.phone) parts.push(`전화 ${biz.phone}`);
  if (biz.email) parts.push(`문의 ${biz.email}`);
  if (parts.length === 0) return null;
  return parts.join(" | ");
}

/** 헤더 검색 placeholder. */
export const SEARCH_PLACEHOLDER = "자동차, 리뷰, 기사 검색…";
