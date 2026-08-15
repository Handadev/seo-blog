/*
 * /sitemap.xml — **사이트맵 인덱스** (M29 분할, seo-rendering §5.1).
 *
 * 분할 전에는 이 경로가 단일 urlset(app/sitemap.ts, Next 파일 규약)이었다. 유형별 분할로
 * 바뀌면서 같은 경로를 **sitemapindex 로 교체**한다 — robots.txt 의 `Sitemap:` 라인과
 * Search Console 에 이미 제출된 URL 이 그대로 살아 있어 **재제출 없이 전환**된다.
 *
 * Next 의 `sitemap.ts` 파일 규약은 urlset 만 표현할 수 있어(sitemapindex 불가) route handler
 * 로 직접 XML 을 쓴다. 그래서 app/sitemap.ts 는 삭제됐다 — 되살리면 이 route 와 충돌한다.
 *
 * 하위 사이트맵 4종:
 *  - /page-sitemap.xml      홈·리뷰 허브(정적, 백엔드 무관)
 *  - /post-sitemap.xml      발행글 + 커버 이미지
 *  - /category-sitemap.xml  카테고리
 *  - /tag-sitemap.xml       색인 대상 태그(카테고리 서브탭 큐레이션, D-4″)
 *
 * /news-sitemap.xml 은 **인덱스에 넣지 않는다** — Google News 전용 채널(48시간 윈도우)이라
 * 일반 색인 사이트맵과 성격이 다르고, robots.txt 가 별도 `Sitemap:` 라인으로 이미 알린다.
 *
 * lastmod: 글 최신 1건만 가볍게 조회해 post·category 사이트맵에 부여한다(카테고리 목록의
 * 변화도 결국 글 발행에서 온다). page·tag 는 근거가 없어 생략 — lastmod 는 선택 필드다.
 * graceful: 조회가 실패해도 lastmod 만 빠지고 인덱스 자체는 항상 완전하다(NFR-8).
 */

import { getPosts } from "@/lib/api";
import {
  renderSitemapIndex,
  toIsoOrUndefined,
  xmlResponse,
  type SitemapIndexEntry,
} from "@/lib/seo/sitemap-xml";
import { SITE_URL } from "@/lib/site";

/** 시간기반 재생성(초) — 발행 webhook purge(§6.2) 사이의 fallback.
 *  세그먼트 config 는 정적 리터럴만 허용해 상수 import 로 대체할 수 없다. */
export const revalidate = 3600; // 1시간 — 전 sitemap route 공통

/** 최신 발행글 1건의 publishedAt — 인덱스 lastmod 힌트용. 실패·빈 목록이면 undefined. */
async function latestPublishedAt(): Promise<string | undefined> {
  const res = await getPosts({ sort: "latest", page: 0, size: 1 }).catch(
    () => null,
  );
  return toIsoOrUndefined(res?.content?.[0]?.publishedAt);
}

export async function GET(): Promise<Response> {
  const lastmod = await latestPublishedAt();

  const entries: SitemapIndexEntry[] = [
    { loc: `${SITE_URL}/page-sitemap.xml` },
    { loc: `${SITE_URL}/post-sitemap.xml`, lastmod },
    { loc: `${SITE_URL}/category-sitemap.xml`, lastmod },
    { loc: `${SITE_URL}/tag-sitemap.xml` },
  ];

  return xmlResponse(renderSitemapIndex(entries), revalidate);
}
