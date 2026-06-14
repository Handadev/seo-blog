/*
 * 관리자 로그인 라우트 (M6 — T6.17, screen-spec §5.1).
 *
 * 동적(CSR) 화면 — AdminShell 없이 .login-screen 단독(shell 핸드오프 규약).
 * (admin)/layout 이 이미 noindex(robots) 와 AdminProviders(인증/테마/토스트)를
 * 제공하므로, 이 라우트는 title 만 보강하고 클라이언트 LoginScreen 을 렌더한다.
 */
import type { Metadata } from "next";
import { getSiteName } from "@/lib/site";
import { LoginScreen } from "./LoginScreen";

// M9: 사이트명 동적 — getSiteName(settings 태그 캐시 공유). fetch 실패 시 "와우인포" 폴백.
export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: `로그인 — ${siteName} Admin`,
  };
}

export default function AdminLoginPage() {
  return <LoginScreen />;
}
