/*
 * 관리자 사이트 설정 API (M7 — T7.9). 권한 SUPER_ADMIN. 응답은 no-store(adminFetch 기본).
 *
 * 백엔드 계약(backend SettingsAdminController·SettingsAdminService, api-spec §5.6):
 *  - GET /api/admin/settings → SiteSettingsDto(허용 키 전체)
 *  - PUT /api/admin/settings → 200 + 갱신된 전체. **부분 갱신** — null 필드는 해당 키를
 *    건드리지 않는다(보내지 않은 탭은 그대로 보존). 변경 1건이라도 있으면 전 페이지 무효화.
 *
 * 이 엔드포인트는 메타·스크립트·광고 키만 다룬다. home_layout·theme_config·브랜드는 전용
 * 엔드포인트(다른 워커 소관)이므로 여기 포함하지 않는다.
 *
 * 검증: siteVerification[i].metaTag 는 단일 <meta> 태그만 허용 — <script> 등 포함 시
 * 백엔드가 422(VALIDATION_FAILED) + fields["siteVerification[i].metaTag"] 로 응답한다.
 * 화면은 AdminApiError.fields 를 행별 인라인 에러로 표시한다.
 *
 * lib/admin/index.ts(불변)는 수정하지 않으므로 "@/lib/admin/settings" 로 직접 import 한다.
 */

import { adminFetch } from "./client";

/** 소유확인 메타 항목 — provider 는 임의 제공자명, metaTag 는 단일 <meta> 문자열. */
export interface SiteVerificationEntry {
  provider: string;
  metaTag: string;
}

/** 애널리틱스 설정 — GA4·Clarity ID + 관리자 트래픽 제외(X-24). */
export interface AnalyticsConfig {
  ga4: string | null;
  clarity: string | null;
  /** 관리자 세션은 추적 스크립트 미주입. */
  excludeAdmin: boolean | null;
}

/**
 * 브랜드 설정 (M9.1) — 사이트명·로고·파비콘. 공개 SITE_NAME·로고·파비콘의 단일 소스.
 * logoMode="image" 면 logoUrl(업로드 URL)을, "monogram" 이면 monogram 글자(1~2자)를 쓴다.
 * 이미지는 base64 가 아니라 uploadImage(M6) 로 업로드한 URL 을 저장한다(api-spec §5).
 */
/**
 * 푸터 소셜 채널 링크 (M25) — 각 채널 프로필 URL(http(s)://). 비우면 푸터에서 해당 아이콘 숨김.
 * 백엔드가 trim·공백→null 정규화하고 http(s) 스킴만 허용한다(≤300자).
 */
export interface SocialLinks {
  x: string | null;
  youtube: string | null;
  instagram: string | null;
  facebook: string | null;
  threads: string | null;
  tiktok: string | null;
  naverBlog: string | null;
  kakaoChannel: string | null;
}

export interface BrandingConfig {
  /** 사이트명(한국어) — 필수. 공개·관리자 전역 브랜드명. */
  nameKo: string;
  /** 사이트명(영문) — 선택. 비우면 한국어 이름으로 폴백. */
  nameEn: string | null;
  /** 사이트 기본 메타 설명(M16) — 선택(≤200자). 검색 스니펫·og:description·RSS 기본값. */
  description: string | null;
  /** 홈 <title> 접미사(M24) — 선택(≤60자). "사이트명 — 태그라인" 으로 브라우저 탭 제목에 노출. */
  tagline?: string | null;
  /** 로고 표시 방식. */
  logoMode: "monogram" | "image";
  /** 모노그램 글자(1~2자). logoMode="monogram" 일 때 마크에 표시. 백엔드 nullable(미설정 null). */
  monogram: string | null;
  /** 업로드된 로고 이미지 URL. logoMode="image" 일 때 사용. */
  logoUrl: string | null;
  /** 업로드된 파비콘 이미지 URL. 없으면 모노그램 폴백(서버 정적). */
  faviconUrl: string | null;
  /** 공개 헤더 '리뷰' 항목 노출 여부(M22, 기본 true). */
  reviewNavEnabled?: boolean;
  /** 공개 헤더 '리뷰' 항목 라벨(M22, 기본 "리뷰", ≤20자). 빈 문자열은 서버가 기본값으로 정규화. */
  reviewNavLabel?: string;
  /** 푸터 소셜 채널 URL(M25) — 선택. 비우면 푸터에서 해당 아이콘 숨김. */
  socialLinks?: SocialLinks | null;
}

/**
 * 사업자 정보 (M9.2) — 푸터·법적페이지의 단일 소스. 통신판매업·전자상거래 표기용.
 * 선택 필드(null 허용)는 미입력 시 표기에서 생략한다.
 */
export interface BusinessInfoConfig {
  /** 상호/회사명. */
  companyName: string;
  /** 대표자명. */
  ceo: string;
  /** 사업자등록번호. */
  bizRegNo: string;
  /** 통신판매업 신고번호 — 선택. */
  mailOrderNo: string | null;
  /** 사업장 주소. */
  address: string;
  /** 대표 문의 이메일. */
  email: string;
  /** 대표 전화번호 — 선택. */
  phone: string | null;
  /** 개인정보 보호책임자명 — 선택(법적페이지 표기). */
  privacyOfficer: string | null;
}

/**
 * 캐시 TTL 설정 (cache_config) — 콘텐츠(장기)·인기순위(단기) max-age(초).
 * 엣지/브라우저 Cache-Control + 프론트 랭킹 섬 갱신 주기를 제어한다.
 */
export interface CacheConfig {
  /** 글/목록/카테고리/태그/테마 콘텐츠 캐시(초) — 장기(60~604800). */
  postMaxAge: number;
  /** 인기순위(조회수 기반) 캐시(초) — 단기(10~3600). */
  rankingMaxAge: number;
}

/**
 * 사이트 설정 GET/PUT 본문 (SiteSettingsDto).
 * PUT 부분 갱신: 보낼 탭의 키만 채우고 나머지는 undefined 로 두면 백엔드가 보존한다.
 */
export interface SiteSettingsDto {
  branding?: BrandingConfig;
  businessInfo?: BusinessInfoConfig;
  siteVerification?: SiteVerificationEntry[];
  analytics?: AnalyticsConfig;
  /** head 주입 스니펫 목록. */
  headScripts?: string[];
  /** body 종료 직전 주입 스니펫 목록. */
  bodyScripts?: string[];
  adsenseCode?: string;
  adsTxt?: string;
  /** robots.txt 본문(raw) — 비우면 공개 /robots.txt 가 기본 규칙으로 폴백. ≤10000자. */
  robotsTxt?: string;
  /** 미디어 기본 저장 포맷 — "webp" | "avif". 미설정 시 서버 기본값(webp). */
  mediaDefaultFormat?: "webp" | "avif";
  /** 캐시 TTL(콘텐츠·인기순위) — 미설정 시 서버 기본값(60/300, 옛 동작 보존). 장기 캐시는 운영자가 설정. */
  cacheConfig?: CacheConfig;
}

/** 설정 조회 — 허용 키 전체. 없는 키는 빈 배열/null. */
export function getSettings(): Promise<SiteSettingsDto> {
  return adminFetch<SiteSettingsDto>("/api/admin/settings");
}

/**
 * 설정 부분 갱신 — 보낸 키만 저장, 갱신된 전체 반환. metaTag 검증 실패 시 422(fields).
 */
export function updateSettings(
  body: SiteSettingsDto,
): Promise<SiteSettingsDto> {
  return adminFetch<SiteSettingsDto>("/api/admin/settings", {
    method: "PUT",
    json: body,
  });
}
