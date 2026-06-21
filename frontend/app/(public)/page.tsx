/*
 * 공개 홈 (/) — 블록 렌더러 (T3.6, screen-spec §4.1).
 *
 * GET /api/home-layout 의 블록 배열을 순서대로 렌더한다. 레이아웃은 레퍼런스 index.html 대응:
 *   <main className="wrap layout no-ad-rail"> = 본문(블록 순차) + 사이드바 2컬럼.
 *   (M20.1: 좌측 광고 레일 제거. 푸터는 (public)/layout.tsx 가 전역 렌더 — 여기서 중복 금지.)
 *
 * 노출 판정(enabled=false·ad 기간 밖)은 BlockRenderer 가 렌더 시점에 한다(Q-API-3).
 * 홈은 ISR — 데이터는 lib/api 함수가 fetch 에 캐시 태그·시간기반 revalidate 를 부여한다.
 * 백엔드 다운 시 getHomeLayout 실패 → 빈 상태 안내(ISR 캐시가 있으면 마지막 HTML 서빙).
 */
import type { Metadata } from "next";
import { getHomeLayout } from "@/lib/api";
import type { HomeLayoutBlock } from "@/lib/types";
import { SITE_URL, getSiteDescription, getSiteName, getSiteTagline } from "@/lib/site";
import {
  BlockRenderer,
  isBlockVisible,
} from "@/components/public/blocks/BlockRenderer";
import { HomeSidebar } from "@/components/public/blocks/HomeSidebar";
import { EmptyState } from "@/components/public/blocks/EmptyState";

/*
 * 홈 ISR — 시간기반 revalidate(seo-rendering §7·§8.2, T5.5).
 * ranking 블록은 조회수 기반이라 발행과 무관하게 변하므로 5분 주기로 갱신,
 * ad 블록 기간 경계도 이 주기에 편승. 조회수 변동으로 홈 전체를 on-demand 무효화하지 않음(안티패턴 회피).
 */
export const revalidate = 300;

// 홈 메타(§3.1) — title="사이트명 — 태그라인"(absolute, 템플릿 미적용), canonical=기본 URL,
// index,follow. OG/Twitter 기본값은 루트 layout 에서 상속. M9: 사이트명 동적(settings 캐시 공유).
// M24: 태그라인(title 접미사)도 branding.tagline 동적 — 관리자 브랜드 탭에서 편집(미설정 시 상수 폴백).
export async function generateMetadata(): Promise<Metadata> {
  const [siteName, description, tagline] = await Promise.all([
    getSiteName(),
    getSiteDescription(),
    getSiteTagline(),
  ]);
  return {
    title: { absolute: tagline ? `${siteName} — ${tagline}` : siteName },
    description,
    alternates: { canonical: `${SITE_URL}/` },
    robots: { index: true, follow: true },
    openGraph: { url: `${SITE_URL}/` },
  };
}

export default async function HomePage() {
  let blocks: HomeLayoutBlock[] = [];
  try {
    const layout = await getHomeLayout();
    blocks = layout.blocks;
  } catch {
    // 백엔드 다운 — ISR 캐시 폴백(있으면 마지막 HTML). 없으면 빈 상태로.
  }

  // 렌더 시점 노출 판정(enabled + ad 기간)을 통과한 블록만.
  const visible = blocks.filter(isBlockVisible);

  return (
    // M20.1: 좌측 광고 레일 제거 → no-ad-rail 로 본문+사이드바 2컬럼.
    <main className="wrap layout no-ad-rail">
      {/* 본문 블록 세로 스택 — 블록 간 일정 간격(globals.css 는 hero/section-head 마진만 가짐). */}
      <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
        {visible.length === 0 ? (
          <EmptyState />
        ) : (
          visible.map((block, i) => (
            <BlockRenderer key={`${block.type}-${i}`} block={block} />
          ))
        )}
      </div>

      <HomeSidebar />
    </main>
  );
}
