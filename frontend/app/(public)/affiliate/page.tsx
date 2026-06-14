/*
 * 제휴 표시 안내 페이지 (T4.9 — SSG 정적).
 *
 * 콘텐츠 소스: doc/legal/affiliate-disclosure-full.md
 * 시각 기준: doc/reference/affiliate.html (.legal-page — globals.css 이식됨)
 */

import type { Metadata } from "next";
import { getSiteName } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: `제휴 표시 안내 — ${siteName}`,
    robots: { index: true, follow: true },
  };
}

export default async function AffiliatePage() {
  const siteName = await getSiteName();
  return (
    <main className="legal-page">
      <div className="lp-head">
        <h1>제휴 표시 안내</h1>
        <p className="lp-sub">
          〈{siteName}〉는 독자에게 유용한 정보를 무료로 제공하기 위해 광고 및
          제휴 마케팅을 통해 운영비를 충당하고 있습니다. 사이트는
          「추천·보증 등에 관한 표시·광고 심사지침」(공정거래위원회)에 따라
          광고·제휴 관계를 투명하게 안내합니다.
        </p>
      </div>

      <h2>1. 광고 및 제휴 운영 고지</h2>
      <p>
        사이트의 일부 콘텐츠에는 광고 또는 제휴 링크가 포함되어 있으며,
        이용자가 해당 링크를 통해 상품·서비스를 구매하거나 특정 행동을 하는
        경우 사이트가 일정액의 수수료를 받을 수 있습니다. 이때 이용자가 부담하는
        가격은 달라지지 않습니다.
      </p>

      <h2>2. 제휴 마케팅(쿠팡 파트너스 등) 표시</h2>
      <p>
        사이트는 쿠팡 파트너스 등 제휴 마케팅 프로그램에 참여하고 있습니다.
        제휴 링크가 포함된 콘텐츠에는 아래와 같은 문구를 함께 표기합니다.
      </p>
      <blockquote>
        &quot;이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따라 일정액의
        수수료를 제공받습니다.&quot;
      </blockquote>
      <ul>
        <li>
          제휴 링크는 콘텐츠 본문 또는 상품 안내 영역에 표시되며, 위 안내
          문구를 함께 노출합니다.
        </li>
        <li>제휴 수수료는 사이트 운영 및 콘텐츠 제작에 사용됩니다.</li>
      </ul>

      <h2>3. 광고(Google AdSense) 안내</h2>
      <p>
        사이트는 Google AdSense를 통해 배너 및 네이티브 형태의 광고를
        게재합니다.
      </p>
      <ul>
        <li>광고는 콘텐츠와 구분되도록 &apos;광고&apos;, &apos;Sponsored&apos; 등으로 표시됩니다.</li>
        <li>
          Google 등 제3자는 쿠키를 활용하여 이용자의 관심에 기반한 맞춤형
          광고를 제공할 수 있습니다.
        </li>
        <li>
          쿠키 및 맞춤형 광고의 수집·거부 방법 등 자세한 사항은{" "}
          <a href="/privacy">개인정보처리방침</a>의 &apos;쿠키&apos; 및 &apos;제3자
          행태정보&apos; 항목에서 확인할 수 있습니다.
        </li>
      </ul>

      <h2>4. 편집 독립성</h2>
      <p>
        사이트는 광고 및 제휴 관계가 콘텐츠의 객관성과 평가에 영향을 미치지
        않도록 노력합니다.
      </p>
      <ul>
        <li>제휴·광고 여부와 무관하게 사이트의 기준에 따라 콘텐츠를 작성합니다.</li>
        <li>
          제휴 수수료를 받는다는 사실이 특정 상품·서비스에 대한 긍정적 평가를
          보장하지 않습니다.
        </li>
        <li>
          콘텐츠에 대한 의견이나 정정 요청은{" "}
          <a href="/contact">문의하기</a>를 통해 접수할 수 있습니다.
        </li>
      </ul>
    </main>
  );
}
