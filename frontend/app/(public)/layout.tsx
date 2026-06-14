/*
 * 공개 영역 레이아웃 (T3.3 — 헤더·푸터·테마·전역 광고 슬롯 조립).
 *
 * 순서: 테마 토큰 주입(ThemeScript FOUC + ThemeStyle 토큰) → 헤더 → 리더보드 광고
 *       → 페이지 본문(children) → Taboola 추천 → 푸터 → 모바일 sticky 하단 광고.
 * 테마는 GET /api/theme → deriveTheme 로 라이트/다크 양쪽 토큰을 파생해 globals.css 를 덮어쓴다.
 * theme fetch 실패 시 globals.css 기본 토큰만으로 폴백(읽기 가용성).
 */
import { getPublicSettings, getTheme } from "@/lib/api";
import type { PublicBranding, PublicBusinessInfo, PublicSettingsDto } from "@/lib/types";
import { DEFAULT_BRANDING } from "@/lib/site";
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
import { SiteVerificationMeta } from "@/components/public/settings/HeadInjection";
import { AnalyticsScripts } from "@/components/public/settings/AnalyticsScripts";
import {
  BodyRawInjection,
  HeadRawInjection,
} from "@/components/public/settings/RawHtmlInjection";
import { JsonLd } from "@/lib/seo/LdScript";
import { buildOrganizationLd, buildWebsiteLd } from "@/lib/seo/jsonld";

export default async function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // 테마·설정은 서로 독립적이라 병렬 fetch(allSettled)로 렌더 지연을 줄인다. 각자 실패해도 개별 폴백.
  const [themeResult, settingsResult] = await Promise.allSettled([
    getTheme(),
    getPublicSettings(),
  ]);

  // theme API 실패 — globals.css 기본 토큰 사용.
  const theme: DerivedTheme | null =
    themeResult.status === "fulfilled" ? deriveTheme(themeResult.value) : null;

  // 사이트 설정(소유확인 메타·애널리틱스·스크립트·AdSense) 실패 — 동적 주입 생략(코어 페이지 정상 렌더).
  const settings: PublicSettingsDto | null =
    settingsResult.status === "fulfilled" ? settingsResult.value : null;

  // 브랜드·사업자 정보(M9) — settings 누락·fetch 실패 시 정적 폴백/표기 생략.
  const branding: PublicBranding = settings?.branding ?? DEFAULT_BRANDING;
  const businessInfo: PublicBusinessInfo | null = settings?.businessInfo ?? null;

  return (
    <>
      {/* 루트 공통 JSON-LD — WebSite(+SearchAction)·Organization (§4.4, 배열 1 script). M9: 동적 브랜드. */}
      <JsonLd data={[buildWebsiteLd(branding), buildOrganizationLd(branding)]} />

      {/* 소유확인 메타(서버 렌더 → <head> 호이스트, 크롤러 가시). 신뢰 코드 주입은 클라이언트(11장). */}
      {settings && (
        <>
          <SiteVerificationMeta entries={settings.siteVerification} />
          <AnalyticsScripts analytics={settings.analytics} />
          <HeadRawInjection
            adsenseCode={settings.adsenseCode}
            headScripts={settings.headScripts}
          />
        </>
      )}

      <ThemeScript defaultMode={theme?.defaultMode ?? "light"} />
      {theme && <ThemeStyle theme={theme} />}

      <SiteHeader branding={branding} />

      <div className="wrap" style={{ paddingTop: 18 }}>
        <AdLeaderboard />
      </div>

      {children}

      <div className="wrap">
        <TaboolaWidget />
      </div>

      <SiteFooter branding={branding} businessInfo={businessInfo} />

      <AdStickyFoot />

      {settings && <BodyRawInjection bodyScripts={settings.bodyScripts} />}
    </>
  );
}
