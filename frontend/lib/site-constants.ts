/*
 * 공개 영역 정적 상수 (T3.3 — 푸터 브랜드·고정 링크).
 *
 * M9: 사업자 정보는 X-30 의 프론트 하드코딩을 폐기하고 DB(settings.businessInfo)로 동적화한다.
 * 아래 BUSINESS_INFO·COPYRIGHT 동적 헬퍼(formatBusinessInfo·copyrightOf)가 단일 소스다.
 * 브랜드명·로고는 lib/site.ts(getSiteBranding) 가, 사이트명 외 정적값(태그라인·링크)은 여기가 담당.
 */

import type { PublicBusinessInfo, SocialLinks } from "./types";

/**
 * 푸터 브랜드 소개문 폴백(footer-brand p). M25부터 운영자가 관리자 '사이트 설명'(branding.description)으로
 * 지정하면 그 값을 쓰고, 미설정 시 이 정적 문구로 폴백한다.
 */
export const SITE_TAGLINE =
  "자동차와 IT 기기의 새로운 소식, 그리고 솔직한 리뷰. 매일 가장 빠르고 깊이 있는 이야기를 전합니다.";

/**
 * 푸터 소셜 채널 노출 순서·라벨 (M25). 실제 URL 은 branding.socialLinks[key] 에서 온다(운영자 설정).
 * key 는 SocialLinks 필드명이자 SOCIAL_ICONS 아이콘 키. URL 이 비면 푸터에서 해당 아이콘을 숨긴다.
 */
export const SOCIAL_ORDER: { key: keyof SocialLinks; label: string }[] = [
  { key: "x", label: "X" },
  { key: "youtube", label: "YouTube" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "threads", label: "Threads" },
  { key: "tiktok", label: "TikTok" },
  { key: "naverBlog", label: "네이버 블로그" },
  { key: "kakaoChannel", label: "카카오톡 채널" },
];

/** 푸터 "회사" 컬럼. */
export const FOOTER_COMPANY_LINKS: { label: string; href: string }[] = [
  { label: "사이트 소개", href: "/about" },
  { label: "문의하기", href: "/contact" },
];

/**
 * 헤더 내비 정보 링크(M27) — 카테고리 탭 뒤에 붙는 고정 항목.
 *
 * 애드센스/E-E-A-T 관점에서 소개·문의는 1클릭 거리여야 한다(기존엔 푸터에만 있었다).
 * 푸터 "회사" 컬럼과 항목이 같지만 헤더/푸터가 독립적으로 바뀔 수 있어 상수를 분리한다.
 * 카테고리 탐색 전용인 모바일 cat-bar 에는 넣지 않고, 데스크톱 main-nav + 모바일 햄버거 메뉴에만 노출한다.
 */
export const HEADER_INFO_LINKS: { label: string; href: string }[] = [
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
