/*
 * 공개 영역 레이아웃 (T3.3 — 헤더·푸터·테마·전역 광고 슬롯 조립).
 *
 * 순서: 테마 토큰 주입(ThemeScript FOUC + ThemeStyle 토큰) → 헤더 → 리더보드 광고
 *       → 페이지 본문(children) → Taboola 추천 → 푸터 → 모바일 sticky 하단 광고.
 * 테마는 GET /api/theme → deriveTheme 로 라이트/다크 양쪽 토큰을 파생해 globals.css 를 덮어쓴다.
 * theme fetch 실패 시 globals.css 기본 토큰만으로 폴백(읽기 가용성).
 */
import { getTheme } from "@/lib/api";
import { deriveTheme, type DerivedTheme } from "@/lib/theme";
import { ThemeScript } from "@/components/public/layout/ThemeScript";
import { ThemeStyle } from "@/components/public/layout/ThemeStyle";
import { SiteHeader } from "@/components/public/layout/SiteHeader";
import { SiteFooter } from "@/components/public/layout/SiteFooter";
import {
  AdLeaderboard,
  AdStickyFoot,
  TaboolaWidget,
} from "@/components/public/ads/AdSlot";
import { JsonLd } from "@/lib/seo/LdScript";
import { buildOrganizationLd, buildWebsiteLd } from "@/lib/seo/jsonld";

export default async function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let theme: DerivedTheme | null = null;
  try {
    theme = deriveTheme(await getTheme());
  } catch {
    // theme API 실패 — globals.css 기본 토큰 사용.
  }

  return (
    <>
      {/* 루트 공통 JSON-LD — WebSite(+SearchAction)·Organization (§4.4, 배열 1 script). */}
      <JsonLd data={[buildWebsiteLd(), buildOrganizationLd()]} />

      <ThemeScript defaultMode={theme?.defaultMode ?? "light"} />
      {theme && <ThemeStyle theme={theme} />}

      <SiteHeader />

      <div className="wrap" style={{ paddingTop: 18 }}>
        <AdLeaderboard />
      </div>

      {children}

      <div className="wrap">
        <TaboolaWidget />
      </div>

      <SiteFooter />

      <AdStickyFoot />
    </>
  );
}
