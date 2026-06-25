import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import {
  OG_DEFAULT,
  SITE_LOCALE,
  SITE_URL,
  getSiteBranding,
  getSiteDescription,
} from "@/lib/site";
import "./globals.css";

// Pretendard 셀프호스팅 — CDN 의존 없음. 빌드 시 번들되어 자체 도메인에서 서빙.
// Variable 폰트라 weight 명시 불필요. font-display:swap, preload(기본 true).
// 성능: woff2는 KS X 1001 상용 한글 2,350자 + 라틴/기호 서브셋(2MB→455KB, LCP 대역폭 경쟁 완화).
// KS X 1001 미포함 음절(똠·뷁 등)은 아래 fallback 시스템 폰트로 렌더.
const pretendard = localFont({
  src: "./fonts/PretendardVariable.woff2",
  display: "swap",
  weight: "45 920",
  variable: "--font-pretendard",
  preload: true,
  fallback: [
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "system-ui",
    "Apple SD Gothic Neo",
    "Noto Sans KR",
    "sans-serif",
  ],
});

// 루트 메타(§3.1) — metadataBase 로 상대 OG/canonical 을 절대화하고, 하위 라우트
// generateMetadata 가 덮어쓸 기본값(title.template·기본 OG·robots index)을 둔다.
// M9: 사이트명·파비콘 동적 — getSiteBranding(settings 태그 캐시 공유). fetch 실패 시 기본 브랜드 폴백.
// 파비콘: branding.faviconUrl 있으면 그 URL 을 <link rel=icon> 으로(정적 app/icon.png 대체),
// 없으면 icons 미지정 → App Router 가 정적 app/icon.png·favicon.ico 를 자동 link(폴백).
// viewport-fit=cover — 노치 단말에서 env(safe-area-inset-*) 가 실제 inset 값을 반환하도록
// 한다(globals.css 의 --safe-top 이 이에 의존). 미설정 시 env() 는 항상 0 으로 폴백돼
// safe-area 대응이 동작하지 않는다. width/initial-scale 은 Next 기본값과 동일(명시).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getSiteBranding();
  const siteName = branding.nameKo;
  // M16: 사이트 설명 동적 — branding.description, 미설정 시 SITE_DESCRIPTION 상수 폴백.
  // getSiteBranding 과 settings 태그 fetch 캐시를 공유해 한 요청 내 중복 호출은 dedupe 된다.
  const description = await getSiteDescription();
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: siteName,
      template: `%s · ${siteName}`,
    },
    description,
    robots: { index: true, follow: true },
    ...(branding.faviconUrl
      ? { icons: { icon: branding.faviconUrl } }
      : {}),
    openGraph: {
      type: "website",
      siteName,
      locale: SITE_LOCALE,
      url: `${SITE_URL}/`,
      images: [{ url: OG_DEFAULT, width: 1200, height: 630, alt: siteName }],
    },
    twitter: {
      card: "summary_large_image",
      images: [OG_DEFAULT],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={pretendard.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
