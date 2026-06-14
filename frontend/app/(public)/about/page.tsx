/*
 * 사이트 소개 페이지 (T4.9 — SSG 정적).
 *
 * 콘텐츠 소스: doc/legal/about-full.md
 * 시각 기준: doc/reference/about.html (.legal-page — globals.css 이식됨)
 *
 * placeholder 는 아래 상수로 대체(임의 운영값 — 실 운영 기준 교체 필요).
 */

import type { Metadata } from "next";
import { getSiteName } from "@/lib/site";

// ── 임의 운영 placeholder 상수 (실 운영 정책 확정 후 교체) ─────────────────
/** 다루는 주제 (임의값) */
const TOPICS = "자동차 신차·리뷰, 모빌리티, 테크 제품·트렌드";
// ─────────────────────────────────────────────────────────────────────────────

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: `사이트 소개 — ${siteName}`,
    robots: { index: true, follow: true },
  };
}

export default async function AboutPage() {
  const siteName = await getSiteName();
  return (
    <main className="legal-page">
      <div className="lp-head">
        <h1>사이트 소개</h1>
        <p className="lp-sub">
          〈{siteName}〉는 자동차와 테크 분야의 핵심 소식을 빠르고 깔끔하게 전하는
          콘텐츠 사이트입니다.
        </p>
      </div>

      <h2>{siteName}는 어떤 곳인가요</h2>
      <p>
        복잡한 정보 속에서 독자가 꼭 알아야 할 내용만 추려, 누구나 쉽게
        이해할 수 있도록 정리해 전달하는 것을 목표로 합니다.
      </p>
      <ul>
        <li>
          <strong>다루는 주제</strong>: {TOPICS}
        </li>
        <li>
          <strong>지향점</strong>: 정확하고 군더더기 없는 정보, 광고에
          휘둘리지 않는 솔직한 콘텐츠
        </li>
      </ul>

      <h2>콘텐츠 작성 원칙</h2>
      <p>{siteName}는 다음 원칙에 따라 콘텐츠를 제작합니다.</p>
      <ol>
        <li>
          <strong>정확성과 출처</strong>: 사실 확인을 거쳐 콘텐츠를 작성하며,
          외부 자료를 인용할 때는 출처를 밝힙니다.
        </li>
        <li>
          <strong>광고·제휴와 콘텐츠의 구분</strong>: 광고 및 제휴 링크는
          일반 콘텐츠와 명확히 구분하여 표시합니다.
        </li>
        <li>
          <strong>독립성</strong>: 광고·제휴 관계가 콘텐츠의 평가와 의견에
          영향을 미치지 않도록 합니다.
        </li>
        <li>
          <strong>정정과 책임</strong>: 오류가 확인되면 신속하게 정정하며,
          독자의 지적과 의견을 환영합니다.
        </li>
      </ol>

      <h2>운영 방식과 수익 모델</h2>
      <p>
        {siteName}는 독자에게 콘텐츠를 무료로 제공하며, 운영비는 광고와 제휴
        마케팅을 통해 충당합니다. 광고·제휴와 관련한 투명한 안내는{" "}
        <a href="/affiliate">제휴 표시 안내</a>에서 확인할 수 있습니다.
      </p>

      <h2>문의</h2>
      <p>
        콘텐츠 제안, 광고·제휴 문의, 정정 요청 등 모든 문의는{" "}
        <a href="/contact">문의하기</a>를 통해 보내주시면 확인 후
        답변드리겠습니다.
      </p>
    </main>
  );
}
