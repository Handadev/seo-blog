/*
 * 동적 커스텀 페이지 /p/[slug] (M20.3 — 푸터 하이브리드 CMS).
 *
 * 관리자가 작성한 일반 페이지(GET /api/pages/{slug} → {slug,title,body})를 렌더한다.
 * body 는 백엔드가 1차 살균한 신뢰 HTML(TipTap 산출)이며, ProseBody(isomorphic-dompurify)
 * 로 2차 살균 후에만 주입한다(security-spec §6.2 — dangerouslySetInnerHTML 격리 지점 재사용).
 *
 * 라우팅: /p/ 프리픽스라 법적 페이지(/about·/terms·/privacy·/affiliate·/contact)와 충돌 없음
 * (법적 페이지는 코드 유지). 미존재·미발행은 getPage 가 null → notFound()(404).
 * ISR: getPage 가 revalidate/캐시태그('page:{slug}'·'footer')를 부여 — 페이지는 정적 셸 프리렌더.
 *
 * Next 16 비대칭: page 본문은 raw 인코딩 slug, generateMetadata 는 평문 — decodeSlugParam 으로 통일.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage } from "@/lib/api";
import { getSiteName } from "@/lib/site";
import { decodeSlugParam } from "@/lib/seo/slug";
import { ProseBody } from "../../posts/[slug]/ProseBody";

/** ISR — on-demand 무효화(footer/page 저장 시) 누락 대비 시간기반 폴백. */
export const revalidate = 300;

interface PageParams {
  params: Promise<{ slug: string }>;
}

/**
 * 커스텀 페이지 메타 — title="{페이지 제목} — {사이트명}". 미존재 시 빈 메타({})
 * (본체에서 notFound 처리). 커스텀 페이지는 색인 대상(index,follow).
 */
export async function generateMetadata({
  params,
}: PageParams): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);
  const page = await getPage(slug);
  if (!page) return {};

  const siteName = await getSiteName();
  return {
    title: `${page.title} — ${siteName}`,
    robots: { index: true, follow: true },
  };
}

export default async function CustomPage({ params }: PageParams) {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);
  const page = await getPage(slug);
  if (!page) notFound();

  return (
    <main className="legal-page">
      <div className="lp-head">
        <h1>{page.title}</h1>
      </div>
      <ProseBody html={page.body} />
    </main>
  );
}
