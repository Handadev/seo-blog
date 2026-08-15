/*
 * /category-sitemap.xml — 카테고리 사이트맵 (M29 분할, seo-rendering §5.1).
 *
 * lastmod = 소속 발행글의 최신 publishedAt(소속 글이 없으면 생략). 이 때문에 발행글 전량을
 * 함께 읽지만, post-sitemap 과 동일 fetch 라 Next 캐시가 흡수한다(sitemap-data 주석).
 * graceful: 백엔드 down 이면 빈 urlset 200(NFR-8).
 */

import {
  getAllPublishedPosts,
  latestPublishedByCategory,
} from "@/lib/seo/sitemap-data";
import {
  renderUrlset,
  toIsoOrUndefined,
  xmlResponse,
  type SitemapUrl,
} from "@/lib/seo/sitemap-xml";
import { getCategories } from "@/lib/api";
import { SITE_URL } from "@/lib/site";
import type { PostSummary } from "@/lib/types";

/** 시간기반 재생성(초) — 발행 webhook purge(§6.2) 사이의 fallback.
 *  세그먼트 config 는 정적 리터럴만 허용해 상수 import 로 대체할 수 없다. */
export const revalidate = 3600; // 1시간 — 전 sitemap route 공통

export async function GET(): Promise<Response> {
  // 독립 fetch — 한쪽이 죽어도 다른 쪽은 살린다(카테고리만 살아도 목록은 낸다).
  const [categories, posts] = await Promise.all([
    getCategories()
      .then((r) => r.content)
      .catch(() => []),
    getAllPublishedPosts().catch(() => [] as PostSummary[]),
  ]);

  const latest = latestPublishedByCategory(posts);

  const urls: SitemapUrl[] = categories.map((c) => ({
    loc: `${SITE_URL}/category/${encodeURIComponent(c.slug)}`,
    lastmod: toIsoOrUndefined(latest.get(c.slug)),
    changefreq: "daily",
    priority: 0.7,
  }));

  return xmlResponse(renderUrlset(urls), revalidate);
}
