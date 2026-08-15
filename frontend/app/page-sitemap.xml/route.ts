/*
 * /page-sitemap.xml — 고정 페이지 사이트맵 (M29 분할, seo-rendering §5.1).
 *
 * 백엔드 데이터에 의존하지 않는 정적 라우트만 담는다. 이 route 는 fetch 가 없어
 * **백엔드 상태와 무관하게 항상 채워진 urlset** 을 낸다(분할 전 sitemap.ts 의
 * "최소 정적 항목은 항상 반환" 보장을 그대로 승계 — NFR-8).
 *
 * ⚠️ 현재 대상은 분할 전과 동일하게 홈·리뷰 허브 2건이다. 법적/소개 페이지(about·contact·
 * privacy·terms·affiliate)와 CMS 페이지(/p/{slug})는 분할 전에도 sitemap 에 없었으므로
 * 범위를 넓히지 않았다(색인 대상 확대는 별도 결정 사항).
 */

import {
  renderUrlset,
  xmlResponse,
  type SitemapUrl,
} from "@/lib/seo/sitemap-xml";
import { SITE_URL } from "@/lib/site";

/** 시간기반 재생성(초) — 발행 webhook purge(§6.2) 사이의 fallback.
 *  세그먼트 config 는 정적 리터럴만 허용해 상수 import 로 대체할 수 없다. */
export const revalidate = 3600; // 1시간 — 전 sitemap route 공통

export async function GET(): Promise<Response> {
  const now = new Date().toISOString();

  const urls: SitemapUrl[] = [
    { loc: `${SITE_URL}/`, lastmod: now, changefreq: "hourly", priority: 1 },
    {
      loc: `${SITE_URL}/reviews`,
      lastmod: now,
      changefreq: "daily",
      priority: 0.8,
    },
  ];

  return xmlResponse(renderUrlset(urls), revalidate);
}
