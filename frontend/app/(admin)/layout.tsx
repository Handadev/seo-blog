/*
 * 관리자 그룹 레이아웃 (M6 — T6.15).
 *
 * - admin.css 만 여기서 import — 공개 globals.css 와 분리(Tailwind preflight 격리,
 *   doc/frontend-tailwind-scope.md). 루트 app/layout.tsx 가 <html><body> 와
 *   globals.css(공개)를 제공하므로, 여기선 .admin-root 가드 div 만 추가한다.
 * - .admin-root 가 모든 admin 토큰·스타일의 스코프 경계다.
 * - AdminThemeScript 가 first paint 전에 data-admin-theme 를 확정(공개 테마와 분리).
 * - AdminProviders(테마·세션·토스트) 로 감싼다.
 * - /admin/* 전역 noindex(robots) — 미들웨어(proxy) 의 헤더와 이중 방어.
 *
 * 사이드바 셸(.app)은 화면별로 <AdminShell> 을 써서 적용한다(로그인 화면은 셸 없이
 * .login-screen 단독). 따라서 이 레이아웃은 셸을 강제하지 않는다.
 */
import type { Metadata } from "next";
import { AdminProviders, AdminThemeScript } from "@/components/admin";
import "./admin.css";

// /admin/* 는 검색 색인 제외(S-3·screen-spec). 미들웨어 X-Robots-Tag 와 이중.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminGroupLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // AdminThemeScript 가 hydration 전에 data-admin-theme 를 주입(FOUC 방지)하므로,
    // 서버 렌더(속성 없음)와의 의도된 불일치를 suppressHydrationWarning 으로 허용한다.
    <div className="admin-root" suppressHydrationWarning>
      <AdminThemeScript />
      <AdminProviders>{children}</AdminProviders>
    </div>
  );
}
