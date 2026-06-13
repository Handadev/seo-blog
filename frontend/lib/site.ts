/*
 * 사이트 전역 설정 — SEO(메타·JSON-LD·sitemap·robots·RSS)·OG 공용 단일 소스.
 * M4에서 lead가 생성: 여러 레인(seo·feeds·legal)이 읽기 전용으로 공유한다.
 * 공개 절대 URL 은 환경변수 NEXT_PUBLIC_SITE_URL(.env.example) 에서 주입,
 * 미설정 시 로컬 폴백. 프로덕션 배포(M8)에서 실도메인 주입.
 */

import { SITE_BRAND } from "./site-constants";

/** 공개 사이트 절대 URL (끝 슬래시 없음). 메타·sitemap·OG·canonical 의 기준. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

/** 사이트명 — 메타 title 템플릿·JSON-LD publisher/Organization 공용. */
export const SITE_NAME = SITE_BRAND.full; // "와우인포"

/** 기본 메타 설명(폴백). */
export const SITE_DESCRIPTION =
  "자동차·IT 기기의 새로운 소식과 솔직한 리뷰 — 와우인포";

/** 기본 OG 이미지(1200×630). 글 og_image·cover_image 폴백 체인의 최종 기본값. */
export const OG_DEFAULT = `${SITE_URL}/og-default.png`;

/** 조직 로고 URL(512×512) — JSON-LD Organization/publisher. App Router 자동 link 의 icon.png. */
export const LOGO_URL = `${SITE_URL}/icon.png`;

/** 콘텐츠 로케일. */
export const SITE_LOCALE = "ko_KR";

/** 절대 URL 헬퍼 — 경로(슬래시 시작)를 절대 URL 로. 한글 slug 는 호출측에서 encodeURIComponent. */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
