/*
 * rss.xml — RSS 2.0 피드 route handler(GET). seo-rendering §5.3·T4.5.
 *
 * 최신 발행글 20건. channel + item. title/description/creator 는 CDATA, link·guid 는 절대 URL
 * (한글 slug encodeURIComponent), pubDate 는 RFC-822(toUTCString). category 는 XML 이스케이프.
 *
 * 강화(벤치마크 정합): content/dc/atom/media/sy 네임스페이스 + 채널 메타(atom:self·generator·image·
 * sy hints) + item 의 dc:creator(저자)·media:content(커버 썸네일). 본문 전문(content:encoded)은
 * 스크래핑 방지를 위해 의도적으로 넣지 않고 요약(dek)만 서빙한다.
 *
 * 저자는 목록 DTO(PostSummary)에 없어 각 글의 상세를 병렬 조회해 조달한다(detail GET 은 조회수
 * 증가 부작용이 없는 순수 조회 — 증가는 별도 POST /{slug}/view). 상세는 이미 캐시되며 피드는
 * 30분당 1회만 재생성되므로 비용은 무시할 수준. 상세 실패 시 해당 item 의 dc:creator 만 생략한다.
 *
 * 캐시: 시간기반 30분 재생성(revalidate=1800) + 발행 webhook 시 Cloudflare purge(§6.2).
 * Content-Type application/rss+xml + Cache-Control max-age=1800.
 *
 * graceful: 백엔드 down 시 getPosts 실패해도 빈 channel 의 valid XML 을 반환(NFR-8).
 */

import { getPost, getPosts } from "@/lib/api";
import {
  DEFAULT_BRANDING,
  SITE_DESCRIPTION,
  SITE_URL,
  absoluteImageUrl,
  absoluteUrl,
  getSiteBranding,
  logoUrlOf,
} from "@/lib/site";
import type { PostSummary, PublicBranding } from "@/lib/types";

/** 시간기반 재생성(초). */
export const revalidate = 1800; // 30분

/** XML 텍스트 노드 이스케이프(CDATA 밖 — category·media 속성 등). */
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

/**
 * 20건의 저자명을 상세 조회로 병렬 수집 → slug→저자명 맵. 글별 override(authorName) 우선,
 * 없으면 author.displayName. 조회 실패/404 는 조용히 건너뛴다(해당 item 에 dc:creator 미출력).
 */
async function collectAuthors(posts: PostSummary[]): Promise<Map<string, string>> {
  const bySlug = new Map<string, string>();
  await Promise.all(
    posts.map(async (p) => {
      try {
        const detail = await getPost(p.slug);
        if (!detail) return;
        const name = detail.authorName ?? detail.author.displayName;
        if (name) bySlug.set(p.slug, name);
      } catch {
        // 저자 미상 — dc:creator 생략.
      }
    }),
  );
  return bySlug;
}

function renderItem(p: PostSummary, author: string | undefined): string {
  const link = postUrl(p.slug);
  const creator = author ? `\n      <dc:creator>${cdata(author)}</dc:creator>` : "";
  // 커버 썸네일 — 아그리게이터/Discover 카드 이미지. coverImage 는 상대(/uploads/...)일 수 있어 절대화.
  const media = p.coverImage
    ? `\n      <media:content url="${escapeXml(absoluteImageUrl(p.coverImage))}" medium="image" />`
    : "";
  return `    <item>
      <title>${cdata(p.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>${creator}
      <description>${cdata(p.dek ?? "")}</description>
      <category>${escapeXml(p.category.name)}</category>${media}
    </item>`;
}

/** 채널 브랜드 값 파생 — getSiteName/getSiteDescription 과 동일 규약을 브랜딩 1회 조회에서 도출. */
function brandOf(branding: PublicBranding): {
  name: string;
  description: string;
  logo: string;
} {
  return {
    name: branding.nameKo || DEFAULT_BRANDING.nameKo,
    description: branding.description?.trim() || SITE_DESCRIPTION,
    logo: logoUrlOf(branding),
  };
}

export async function GET(): Promise<Response> {
  const [posts, branding] = await Promise.all([
    getPosts({ sort: "latest", size: 20 })
      .then((r) => r.content)
      .catch(() => [] as PostSummary[]),
    getSiteBranding(),
  ]);

  const { name, description, logo } = brandOf(branding);
  const authors = await collectAuthors(posts);

  const items = posts
    .map((p) => renderItem(p, authors.get(p.slug)))
    .join("\n");
  const lastBuildDate = new Date().toUTCString();
  const feedUrl = `${SITE_URL}/rss.xml`;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
     xmlns:content="http://purl.org/rss/1.0/modules/content/"
     xmlns:dc="http://purl.org/dc/elements/1.1/"
     xmlns:atom="http://www.w3.org/2005/Atom"
     xmlns:sy="http://purl.org/rss/1.0/modules/syndication/"
     xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${cdata(name)}</title>
    <atom:link href="${feedUrl}" rel="self" type="application/rss+xml" />
    <link>${SITE_URL}</link>
    <description>${cdata(description)}</description>
    <language>ko-kr</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <sy:updatePeriod>hourly</sy:updatePeriod>
    <sy:updateFrequency>1</sy:updateFrequency>
    <generator>Next.js</generator>
    <image>
      <url>${escapeXml(logo)}</url>
      <title>${cdata(name)}</title>
      <link>${SITE_URL}</link>
    </image>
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
