import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Pretendard 셀프호스팅 — CDN 의존 없음. 빌드 시 번들되어 자체 도메인에서 서빙.
// Variable 폰트라 weight 명시 불필요. font-display:swap, preload(기본 true).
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

export const metadata: Metadata = {
  title: {
    default: "와우인포",
    template: "%s · 와우인포",
  },
  description: "자동차·IT·뉴스 정보와 리뷰",
};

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
