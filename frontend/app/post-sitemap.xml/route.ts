/*
 * /post-sitemap.xml — 발행글(PUBLISHED) 사이트맵 (M29 분할, seo-rendering §5.1).
 *
 * 커버 이미지를 <image:image> 로 첨부해 이미지 검색 유입을 노린다. DRAFT·예약(미래 publishedAt)은
 * 애초에 공개 목록 API 가 주지 않으므로 별도 필터가 필요 없다.
 * graceful: 백엔드 down 이면 빈 urlset 200(NFR-8).
 */

import { getAllPublishedPosts } from "@/lib/seo/sitemap-data";
import {
  renderUrlset,
  toIsoOrUndefined,
  xmlResponse,
  type SitemapUrl,
} from "@/lib/seo/sitemap-xml";
import { SITE_URL, absoluteImageUrl } from "@/lib/site";
import type { PostSummary } from "@/lib/types";

/** 시간기반 재생성(초) — 발행 webhook purge(§6.2) 사이의 fallback.
 *  세그먼트 config 는 정적 리터럴만 허용해 상수 import 로 대체할 수 없다. */
export const revalidate = 3600; // 1시간 — 전 sitemap route 공통

export async function GET(): Promise<Response> {
  const posts = await getAllPublishedPosts().catch(() => [] as PostSummary[]);

  const urls: SitemapUrl[] = posts.map((p) => ({
    loc: `${SITE_URL}/posts/${encodeURIComponent(p.slug)}`,
    lastmod: toIsoOrUndefined(p.publishedAt),
    changefreq: "weekly",
    priority: 0.8,
    // coverImage 는 상대(/uploads/...)일 수 있어 절대화. 비어 있으면 <image:image> 생략.
    ...(p.coverImage ? { images: [absoluteImageUrl(p.coverImage)] } : {}),
  }));

  return xmlResponse(renderUrlset(urls), revalidate);
}
