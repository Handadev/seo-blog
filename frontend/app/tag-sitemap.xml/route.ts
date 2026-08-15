/*
 * /tag-sitemap.xml — 태그 사이트맵 (M29 분할, seo-rendering §5.1).
 *
 * 수록 대상은 **색인 대상 태그만**(카테고리 서브탭 큐레이션 태그 합집합, 결정 D-4″).
 * 판정은 lib/seo/indexable-tags 단일 소스를 tag/[slug] 의 robots 와 공유한다 —
 * 여기서만 넣거나 빼면 "sitemap 에는 있는데 noindex" 라는 색인 혼선이 생긴다.
 *
 * lastmod 는 생략한다(태그별 최신 발행일을 주는 API 가 없고, lastmod 는 선택 필드).
 * graceful: 카테고리 fetch 실패 시 빈 urlset 200(NFR-8).
 */

import { getIndexableTagSlugs } from "@/lib/seo/indexable-tags";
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
  const slugs = await getIndexableTagSlugs();

  const urls: SitemapUrl[] = [...slugs].map((slug) => ({
    loc: `${SITE_URL}/tag/${encodeURIComponent(slug)}`,
    changefreq: "weekly",
    priority: 0.5,
  }));

  return xmlResponse(renderUrlset(urls), revalidate);
}
