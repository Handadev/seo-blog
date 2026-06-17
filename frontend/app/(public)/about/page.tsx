/*
 * 사이트 소개 페이지 (M21.2 — CMS 전환). 고정 slug="about".
 *
 * 본문은 백엔드 GET /api/pages/about 가 반환(사업자정보 토큰 치환·1차 살균 완료).
 * URL·디자인(.legal-page)·메타(index,follow)는 기존 정적 페이지와 동일하게 유지한다.
 * 렌더·2차 살균·graceful 폴백은 공유 CmsLegalPage 컴포넌트가 담당한다.
 */
import type { Metadata } from "next";
import { getSiteName } from "@/lib/site";
import { CmsLegalPage } from "@/components/public/CmsLegalPage";

/** ISR — 페이지 저장 시 on-demand 무효화 누락 대비 시간기반 폴백. */
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: `사이트 소개 — ${siteName}`,
    robots: { index: true, follow: true },
  };
}

export default function AboutPage() {
  return <CmsLegalPage slug="about" fallbackTitle="사이트 소개" />;
}
