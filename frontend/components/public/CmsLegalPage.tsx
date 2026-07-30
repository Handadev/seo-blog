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
 *
 * M27: 본문에 h1 이 없으면 page.title 로 h1 을 보강한다.
 * 시드(V9) 본문은 .lp-head(h1+부제)를 포함하지만, 운영자가 에디터로 다시 저장하면 백엔드 살균
 * (HtmlSanitizer 허용 태그 = p/h2/h3/h4 …)이 h1 을 제거하므로 그 페이지만 h1 이 사라진다.
 * 관리자 화면에서는 복구할 수 없어 렌더 경계에서 보강한다(살균 정책은 그대로 — 허용 태그에 h1 을
 * 넣으면 글 본문에서도 h1 을 쓸 수 있게 되어 글 제목 h1 과 중복될 수 있다).
 * 본문에 h1 이 이미 있으면(시드 원본 유지 페이지) 보강하지 않으므로 h1 은 항상 정확히 1개다.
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

/**
 * 본문에 h1 이 있는지 — 여닫는 문자로 태그 경계를 확인해 h10 같은 가상의 태그명 오탐을 막는다.
 * 백엔드 1차 살균을 통과한 신뢰 HTML 이 입력이라 파서 없이 판정한다.
 */
function hasH1(html: string): boolean {
  return /<h1[\s/>]/i.test(html);
}

export async function CmsLegalPage({ slug, fallbackTitle }: CmsLegalPageProps) {
  const page = await getPage(slug).catch(() => null);

  return (
    <main className="legal-page">
      {page?.body ? (
        // 본문 HTML 자체가 .lp-head(제목·부제)부터 포함한다(V9 시드). .legal-page 가 본문
        // 타이포를 전담하므로 .prose 가 아닌 중립 래퍼("lp-body")로 주입 — 제목 중복·.prose 충돌 방지.
        <>
          {/* 살균으로 h1 이 사라진 페이지만 보강(M27). CSS 는 .legal-page 자손 셀렉터라
              .lp-body 밖에 있어도 시드 .lp-head 와 동일하게 스타일링된다. */}
          {!hasH1(page.body) && (
            <div className="lp-head">
              <h1>{page.title || fallbackTitle}</h1>
            </div>
          )}
          <ProseBody html={page.body} className="lp-body" />
        </>
      ) : (
        // graceful degrade — 본문 fetch 실패 시 제목만.
        <div className="lp-head">
          <h1>{page?.title || fallbackTitle}</h1>
        </div>
      )}
    </main>
  );
}
