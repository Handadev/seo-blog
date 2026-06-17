/*
 * 개인정보처리방침 페이지 (M21.2 — CMS 전환). 고정 slug="privacy".
 *
 * 본문은 백엔드 GET /api/pages/privacy 가 반환한다. 보호책임자·문의 이메일 등 사업자정보는
 * 이제 백엔드가 본문 {{토큰}} 으로 치환하므로(렌더 시 settings 주입), 기존 settings 직접
 * fetch 동적주입은 제거했다. URL·디자인·메타(index,follow)는 기존과 동일하게 유지한다.
 */
import type { Metadata } from "next";
import { getSiteName } from "@/lib/site";
import { CmsLegalPage } from "@/components/public/CmsLegalPage";

/** ISR — 페이지 저장 시 on-demand 무효화 누락 대비 시간기반 폴백. */
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: `개인정보처리방침 — ${siteName}`,
    robots: { index: true, follow: true },
  };
}

export default function PrivacyPage() {
  return <CmsLegalPage slug="privacy" fallbackTitle="개인정보처리방침" />;
}
