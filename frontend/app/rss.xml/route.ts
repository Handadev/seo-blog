/*
 * rss.xml — RSS 2.0 피드 route handler(GET). seo-rendering §5.3·T4.5.
 *
 * 최신 발행글 20건. channel + item. title/description 은 CDATA, link·guid 는 절대 URL
 * (한글 slug encodeURIComponent), pubDate 는 RFC-822(toUTCString). category 는 XML 이스케이프.
 *
 * 캐시: 시간기반 30분 재생성(revalidate=1800) + 발행 webhook 시 Cloudflare purge(§6.2).
 * Content-Type application/rss+xml + Cache-Control max-age=1800.
 *
 * graceful: 백엔드 down 시 getPosts 실패해도 빈 channel 의 valid XML 을 반환(NFR-8).
 */

import { getPosts } from "@/lib/api";
import {
  SITE_URL,
  absoluteUrl,
  getSiteDescription,
  getSiteName,
} from "@/lib/site";
import type { PostSummary } from "@/lib/types";

/** 시간기반 재생성(초). */
export const revalidate = 1800; // 30분

/** XML 텍스트 노드 이스케이프(CDATA 밖 — category 등). */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** CDATA 내부에 ']]>' 가 들어가 조기 종료되는 것을 막는다. */
function cdata(value: string): string {
  return `<![CDATA[${value.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

/** 글 상세 절대 URL — 한글 slug 퍼센트 인코딩(§10.5). */
function postUrl(slug: string): string {
  return absoluteUrl(`/posts/${encodeURIComponent(slug)}`);
}

function renderItem(p: PostSummary): string {
  const link = postUrl(p.slug);
  return `    <item>
      <title>${cdata(p.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>
      <description>${cdata(p.dek ?? "")}</description>
      <category>${escapeXml(p.category.name)}</category>
    </item>`;
}

export async function GET(): Promise<Response> {
  const [posts, siteName, description] = await Promise.all([
    getPosts({ sort: "latest", size: 20 })
      .then((r) => r.content)
      .catch(() => [] as PostSummary[]),
    getSiteName(),
    getSiteDescription(),
  ]);

  const items = posts.map(renderItem).join("\n");
  const lastBuildDate = new Date().toUTCString();

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${cdata(siteName)}</title>
    <link>${SITE_URL}</link>
    <description>${cdata(description)}</description>
    <language>ko-kr</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=1800",
    },
  });
}
