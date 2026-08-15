/*
 * 사이트 전역 설정 — SEO(메타·JSON-LD·sitemap·robots·RSS)·OG 공용 단일 소스.
 * M4에서 lead가 생성: 여러 레인(seo·feeds·legal)이 읽기 전용으로 공유한다.
 *
 * M9(브랜드 동적화): 사이트명·로고·파비콘을 빌드 상수 → DB(GET /api/settings.branding) 기반으로.
 * SITE_NAME 같은 동기 상수는 비동기 헬퍼(getSiteBranding/siteName/...)로 대체된다.
 * 공개 절대 URL(SITE_URL)만 환경변수 유지(도메인은 .env, 멀티 인스턴스 배포 M9.3).
 * fetch 실패 시 DEFAULT_* 정적 폴백으로 graceful degrade(읽기 가용성 유지).
 */

import { getPublicSettings } from "./api";
import type { ApiFetchOptions } from "./api";
import type { PublicBranding } from "./types";

/**
 * 공개 사이트 절대 URL (끝 슬래시 없음). 메타·sitemap·OG·canonical 의 기준.
 *
 * 서버 전용 런타임 변수(process.env.SITE_URL) — NEXT_PUBLIC_ 접두를 일부러 뺐다.
 * NEXT_PUBLIC_* 는 next build 시점에 서버·클라 번들 양쪽에 리터럴로 굳어 런타임 env 로
 * 절대 안 바뀐다. 그러면 멀티 인스턴스(M9.3)가 frontend 이미지 1벌을 공유할 때 모든 브랜드가
 * 빌드 때 박힌 한 도메인으로 틀어진다(sitemap·canonical·OG). 런타임 변수로 두면 브랜드별
 * .env 의 SITE_URL 로 구분되고 backend 와 동일하게 이미지 1벌을 공유한다.
 *
 * ⚠️ 서버 컴포넌트/route 에서만 import 할 것. 클라이언트 번들에서는 process.env.SITE_URL 이
 * undefined → 폴백 localhost 가 되므로, 클라에서 절대 URL 이 필요하면 window.location 을 쓴다.
 */
export const SITE_URL = (
  process.env.SITE_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

/** 콘텐츠 로케일. */
export const SITE_LOCALE = "ko_KR";

// ── 정적 폴백(설정 미설정·fetch 실패 시) ──────────────────────────

/** 브랜드 기본값 — DB 미설정·fetch 실패 시 폴백. M4 의 "와우인포" 기본 브랜드. */
export const DEFAULT_BRANDING: PublicBranding = {
  nameKo: "와우인포",
  nameEn: null,
  description: null,
  tagline: null,
  logoMode: "monogram",
  monogram: "W",
  logoUrl: null,
  faviconUrl: null,
  reviewNavEnabled: true,
  reviewNavLabel: "리뷰",
  socialLinks: null,
};

/** 기본 메타 설명(폴백). branding.description 미설정·fetch 실패 시 getSiteDescription 이 이 상수로 폴백. */
export const SITE_DESCRIPTION =
  "자동차·IT 기기의 새로운 소식과 솔직한 리뷰 — 와우인포";

/** 기본 OG 이미지(1200×630). 글 og_image·cover_image 폴백 체인의 최종 기본값. 정적 자산. */
export const OG_DEFAULT = `${SITE_URL}/og-default.png`;

/** 정적 폴백 로고 URL(512×512) — branding.logoUrl 미설정 시. App Router 자동 link 의 icon.png. */
export const DEFAULT_LOGO_URL = `${SITE_URL}/icon.png`;

/**
 * 기본 robots.txt 규칙 — 관리자 미설정·fetch 실패 시 폴백. 현행 정적 robots 규칙 보존:
 * /admin(관리자·noindex 이중 방어)·/api/(프록시)·/search(thin content) 차단. Sitemap·Host 는 buildRobotsTxt 가 부여.
 */
export const DEFAULT_ROBOTS_TXT = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /search`;

/**
 * 공개 /robots.txt 본문 조립 — 관리자 설정(custom)이 있으면 그대로 쓰되, 없거나 공백이면 기본 규칙으로 폴백.
 * 어느 경우든 Sitemap·Host 라인을 보장한다(운영자가 raw 편집 시 sitemap 을 빠뜨려 색인 누락되는 실수 방지).
 * 이미 Sitemap:/Host: 라인이 있으면 중복 추가하지 않는다(대소문자 무시).
 */
export function buildRobotsTxt(custom: string | null | undefined): string {
  const base = (custom ?? "").trim() || DEFAULT_ROBOTS_TXT;
  const lines = [base];
  // 일반 sitemap + 뉴스 sitemap 을 각각 보장(둘 다 색인 경로가 다름). 이미 명시된 URL 은 중복 추가하지 않는다.
  // /sitemap.xml 은 M29 분할 이후 **사이트맵 인덱스**다 — 하위 4종(page/post/category/tag)은
  // 인덱스가 참조하므로 robots 에 따로 적지 않는다. 경로가 그대로라 GSC 재제출도 필요 없다.
  if (!/^\s*sitemap:.*\/sitemap\.xml\s*$/im.test(base)) {
    lines.push(`Sitemap: ${SITE_URL}/sitemap.xml`);
  }
  if (!/^\s*sitemap:.*\/news-sitemap\.xml\s*$/im.test(base)) {
    lines.push(`Sitemap: ${SITE_URL}/news-sitemap.xml`);
  }
  if (!/^\s*host:/im.test(base)) {
    lines.push(`Host: ${SITE_URL}`);
  }
  return `${lines.join("\n")}\n`;
}

// ── 동적 브랜드 조회(설정 태그 캐시 공유) ─────────────────────────

/**
 * 공개 브랜드 설정 — getPublicSettings(settings 태그) 기반. fetch·branding 누락 시 DEFAULT_BRANDING.
 * 모든 generateMetadata·sitemap·rss·레이아웃·헤더/푸터가 이 단일 헬퍼로 브랜드를 읽는다.
 * settings 태그를 공유하므로 한 요청 내 dedupe(Next fetch 캐시) + 설정 변경 시 일괄 무효화.
 */
export async function getSiteBranding(
  opts: ApiFetchOptions = {},
): Promise<PublicBranding> {
  try {
    const settings = await getPublicSettings(opts);
    return settings.branding ?? DEFAULT_BRANDING;
  } catch {
    return DEFAULT_BRANDING;
  }
}

/** 사이트명 — branding.nameKo. 메타 title 템플릿·JSON-LD publisher 공용(비동기). */
export async function getSiteName(opts: ApiFetchOptions = {}): Promise<string> {
  return (await getSiteBranding(opts)).nameKo || DEFAULT_BRANDING.nameKo;
}

/**
 * 사이트 기본 메타 설명 — branding.description(M16). 미설정·공백·fetch 실패 시 SITE_DESCRIPTION 상수 폴백.
 * 루트/홈 메타 description·og:description·RSS channel description 공용(getSiteName 과 동형, settings 태그 캐시 공유).
 */
export async function getSiteDescription(
  opts: ApiFetchOptions = {},
): Promise<string> {
  return (await getSiteBranding(opts)).description?.trim() || SITE_DESCRIPTION;
}

/**
 * 홈 <title> 접미사 — branding.tagline(M24). 미설정·공백·fetch 실패 시 빈 문자열을 반환한다
 * (호출측이 접미사 없이 사이트명만 노출 — 브랜드 고정 폴백 문구 없음, 화이트라벨). settings 태그 캐시 공유.
 */
export async function getSiteTagline(
  opts: ApiFetchOptions = {},
): Promise<string> {
  return (await getSiteBranding(opts)).tagline?.trim() || "";
}

/**
 * 조직 로고 URL — branding.logoMode/logoUrl 기반. 이미지 로고면 그 URL(절대화), 아니면 정적 폴백.
 * JSON-LD Organization/publisher logo 용.
 */
export function logoUrlOf(branding: PublicBranding): string {
  // 업로드 로고는 same-origin 상대경로(/uploads/...)만 — 백엔드가 검증 강화(임의 외부 URL 불가).
  // JSON-LD logo 는 절대 URL 이 필요하므로 same-origin 으로 절대화한다(http 절대 URL 분기 제거).
  if (
    branding.logoMode === "image" &&
    branding.logoUrl &&
    branding.logoUrl.startsWith("/uploads/")
  ) {
    return absoluteUrl(branding.logoUrl);
  }
  return DEFAULT_LOGO_URL;
}

/** 절대 URL 헬퍼 — 경로(슬래시 시작)를 절대 URL 로. 한글 slug 는 호출측에서 encodeURIComponent. */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * 이미지 URL 절대화 — coverImage/ogImage 는 업로드 상대경로(/uploads/...)이거나 이미 절대 URL 일 수 있다.
 * sitemap <image:image>·RSS media:content 처럼 절대 URL 이 요구되는 곳에서 공용으로 쓴다(jsonld articleImage 와 동일 규약).
 */
export function absoluteImageUrl(src: string): string {
  return src.startsWith("http") ? src : absoluteUrl(src);
}
