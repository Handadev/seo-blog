/*
 * 시스템(법적/소개) 페이지 공유 렌더러 (M21.2 — 페이지 CMS 전환).
 *
 * /about·/terms·/privacy·/contact·/affiliate 라우트가 각자의 고정 slug 로 이 컴포넌트를
 * 렌더한다. 본문은 백엔드 GET /api/pages/{slug} 가 반환하는 신뢰 HTML 이며, 사업자정보
 * {{토큰}} 치환·1차 살균이 모두 끝난 상태다(FE 에는 토큰 로직 없음 — 받은 body 그대로 렌더).
 * ProseBody(isomorphic-dompurify) 로 2차 살균 후에만 dangerouslySetInnerHTML 로 주입한다.
 *
 * 디자인은 기존 정적 페이지와 동일하게 .legal-page/.lp-head 구조를 유지한다.
 * 시스템 페이지는 시드(V9)로 항상 존재하므로 notFound 는 쓰지 않는다 — getPage 가 null
 * (미존재·미발행·fetch 실패)인 경우엔 제목만 있는 최소 셸로 graceful degrade 한다.
 */
import { getPage } from "@/lib/api";
import { ProseBody } from "@/app/(public)/posts/[slug]/ProseBody";

/** ISR — 페이지/footer 저장 시 on-demand 무효화 누락 대비 시간기반 폴백. */
export const revalidate = 300;

interface CmsLegalPageProps {
  /** 고정 slug = 라우트명(about/terms/privacy/contact/affiliate). */
  slug: string;
  /** getPage 가 null 일 때(시스템 페이지는 정상적으로 존재) 보여줄 제목 폴백. */
  fallbackTitle: string;
}

export async function CmsLegalPage({ slug, fallbackTitle }: CmsLegalPageProps) {
  const page = await getPage(slug).catch(() => null);

  return (
    <main className="legal-page">
      {page?.body ? (
        // 본문 HTML 자체가 .lp-head(제목·부제)부터 포함한다(V9 시드). .legal-page 가 본문
        // 타이포를 전담하므로 .prose 가 아닌 중립 래퍼("lp-body")로 주입 — 제목 중복·.prose 충돌 방지.
        <ProseBody html={page.body} className="lp-body" />
      ) : (
        // graceful degrade — 본문 fetch 실패 시 제목만.
        <div className="lp-head">
          <h1>{page?.title || fallbackTitle}</h1>
        </div>
      )}
    </main>
  );
}
