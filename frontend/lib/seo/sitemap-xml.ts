/*
 * 사이트맵 XML 렌더 공용 모듈 (M29 — seo-rendering §5.1).
 *
 * 사이트맵을 유형별로 분할(sitemap index + 하위 urlset 4종)하면서, 각 route handler 가
 * 같은 XML 조립 코드를 복제하지 않도록 렌더러를 한곳에 모았다. Next 의 `sitemap.ts`
 * 파일 규약은 **단일 urlset 만** 산출할 수 있어(sitemapindex 표현 불가) route handler
 * 로 직접 XML 을 쓴다 — 기존 `news-sitemap.xml/route.ts` 와 같은 패턴이다.
 *
 * 규약(sitemaps.org 0.9):
 *  - <loc> 는 절대 URL + 퍼센트 인코딩(한글 slug, §10.5) + XML 이스케이프.
 *  - <lastmod> 는 W3C Datetime(ISO-8601). 값을 모르면 **생략**(빈 태그는 무효).
 *  - urlset 1개당 URL 5만 / 압축 전 50MB, sitemapindex 1개당 sitemap 5만 상한.
 */

/** XML 텍스트 노드·속성 이스케이프. URL 의 &(쿼리 구분자) 도 반드시 &amp; 로 나가야 한다. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** urlset 의 <url> 한 건. changefreq·priority 는 선택(주요 검색엔진이 사실상 무시하나 규약상 유효). */
export interface SitemapUrl {
  /** 절대 URL. 경로의 한글 slug 는 호출측에서 encodeURIComponent 된 상태로 넘긴다. */
  loc: string;
  /** ISO-8601 문자열. 모르면 생략. */
  lastmod?: string;
  changefreq?:
    | "always"
    | "hourly"
    | "daily"
    | "weekly"
    | "monthly"
    | "yearly"
    | "never";
  /** 0.0~1.0. */
  priority?: number;
  /** 이미지 검색 유입용 <image:image> — 절대 URL 배열. 비면 생략. */
  images?: string[];
}

/** sitemapindex 의 <sitemap> 한 건. */
export interface SitemapIndexEntry {
  loc: string;
  lastmod?: string;
}

/** ISO-8601 로 정규화. 파싱 불가면 undefined(=> lastmod 생략). */
export function toIsoOrUndefined(
  value: string | Date | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function renderImage(src: string): string {
  return `    <image:image><image:loc>${escapeXml(src)}</image:loc></image:image>`;
}

function renderUrl(u: SitemapUrl): string {
  const lines = [`    <loc>${escapeXml(u.loc)}</loc>`];
  if (u.lastmod) lines.push(`    <lastmod>${u.lastmod}</lastmod>`);
  if (u.changefreq) lines.push(`    <changefreq>${u.changefreq}</changefreq>`);
  if (u.priority !== undefined) {
    lines.push(`    <priority>${u.priority.toFixed(1)}</priority>`);
  }
  for (const src of u.images ?? []) lines.push(renderImage(src));
  return `  <url>\n${lines.join("\n")}\n  </url>`;
}

/**
 * <urlset> 문서 문자열. 항목이 0건이어도 **유효한 빈 urlset** 을 반환한다
 * (백엔드 down 시에도 200 유효 XML — NFR-8).
 */
export function renderUrlset(urls: SitemapUrl[]): string {
  const body = urls.map(renderUrl).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${body}
</urlset>`;
}

/** <sitemapindex> 문서 문자열. */
export function renderSitemapIndex(entries: SitemapIndexEntry[]): string {
  const body = entries
    .map((e) => {
      const lines = [`    <loc>${escapeXml(e.loc)}</loc>`];
      if (e.lastmod) lines.push(`    <lastmod>${e.lastmod}</lastmod>`);
      return `  <sitemap>\n${lines.join("\n")}\n  </sitemap>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</sitemapindex>`;
}

/**
 * 사이트맵 응답 공통 헤더.
 *
 * ⚠️ `max-age` 를 길게 주지 않는다. 캐싱은 **Next 의 ISR 캐시가 담당**하고(각 route 의
 * `revalidate=3600` + `revalidateTag` on-demand 무효화), 그 무효화는 서버 캐시에만 닿는다.
 * 브라우저·CDN 에 긴 `max-age` 를 주면 운영자가 카테고리 서브탭을 고쳐 무효화가 돌아도
 * **엣지에 남은 옛 sitemap 이 그대로 나가** 무효화가 무의미해진다. `max-age=0,
 * must-revalidate` 로 매 요청을 Next 로 돌리고, 응답 자체는 ISR 캐시에서 즉시 나간다
 * (sitemap 은 요청 빈도가 낮아 성능 손해가 사실상 없다).
 */
export function xmlResponse(xml: string): Response {
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
