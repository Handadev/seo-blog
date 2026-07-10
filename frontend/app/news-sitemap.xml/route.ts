/*
 * /news-sitemap.xml — Google News 사이트맵 route handler(GET). seo-rendering §5.1 확장.
 *
 * 일반 sitemap(app/sitemap.ts)과 별개로, 최근 48시간 내 발행글만 담는 뉴스 전용 사이트맵.
 * 속보성 콘텐츠(자동차·경제 뉴스)를 Google News/Discover 색인 큐에 신속 노출하기 위한 채널이다.
 * news: 네임스페이스로 publication(name/language) + publication_date + title 을 제공한다.
 *
 * 규약(Google News):
 *  - 최근 2일 이내 발행글만(그보다 오래된 글은 뉴스 색인 대상이 아님).
 *  - URL 1,000개 상한(초과 분할은 콘텐츠 급증 시 도입).
 *  - publication_date 는 발행 시각(W3C/ISO-8601, 타임존 포함).
 *
 * 캐시: 뉴스 신선도가 중요하므로 짧은 재생성(revalidate=600, 10분) + 발행 webhook purge(§6.2).
 * graceful: 백엔드 down 시 getPosts 실패해도 빈 urlset 의 valid XML 을 반환한다(NFR-8).
 */

import { getPosts } from "@/lib/api";
import { SITE_LOCALE, absoluteUrl, getSiteName } from "@/lib/site";
import type { PostSummary } from "@/lib/types";

/** 시간기반 재생성(초) — 뉴스 신선도 우선. */
export const revalidate = 600; // 10분

/** 뉴스 색인 윈도우(시간). Google News 는 최근 2일 이내 발행글만 뉴스 대상으로 본다. */
const NEWS_WINDOW_HOURS = 48;

/** 뉴스 사이트맵 URL 상한(Google 규약). */
const NEWS_URL_CAP = 1000;

/** XML 텍스트 노드 이스케이프(title·publication name). */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** 글 상세 절대 URL — 한글 slug 퍼센트 인코딩(§10.5). */
function postUrl(slug: string): string {
  return absoluteUrl(`/posts/${encodeURIComponent(slug)}`);
}

/**
 * 최근 48시간 내 발행글 수집. getPosts 는 latest(발행 최신순) 정렬이라, 윈도우를 벗어난 글이 나오면
 * 이후는 전부 더 오래됐으므로 조기 종료한다. URL 상한(1,000)에도 걸리면 중단.
 */
async function getRecentPosts(cutoffMs: number): Promise<PostSummary[]> {
  const size = 50; // 서버 size 상한
  const recent: PostSummary[] = [];
  const first = await getPosts({ sort: "latest", page: 0, size });
  for (let page = 0; page < first.totalPages; page++) {
    const res =
      page === 0 ? first : await getPosts({ sort: "latest", page, size });
    let reachedOld = false;
    for (const p of res.content) {
      if (new Date(p.publishedAt).getTime() < cutoffMs) {
        reachedOld = true;
        break;
      }
      recent.push(p);
      if (recent.length >= NEWS_URL_CAP) return recent;
    }
    if (reachedOld) break;
  }
  return recent;
}

function renderUrl(p: PostSummary, publicationName: string): string {
  // news:language 는 ISO 639 언어코드(ko). SITE_LOCALE(ko_KR)에서 언어 부분만 취한다.
  const language = SITE_LOCALE.split("_")[0];
  return `  <url>
    <loc>${postUrl(p.slug)}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapeXml(publicationName)}</news:name>
        <news:language>${language}</news:language>
      </news:publication>
      <news:publication_date>${new Date(p.publishedAt).toISOString()}</news:publication_date>
      <news:title>${escapeXml(p.title)}</news:title>
    </news:news>
  </url>`;
}

export async function GET(): Promise<Response> {
  const cutoffMs = Date.now() - NEWS_WINDOW_HOURS * 60 * 60 * 1000;

  const [posts, publicationName] = await Promise.all([
    getRecentPosts(cutoffMs).catch(() => [] as PostSummary[]),
    getSiteName(),
  ]);

  const urls = posts.map((p) => renderUrl(p, publicationName)).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}
