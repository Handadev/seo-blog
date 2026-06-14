/*
 * 문의하기 페이지 (T4.9 — SSG 정적, M9.2 사업자 정보 동적화).
 *
 * 콘텐츠 소스: doc/legal/contact-full.md
 * 시각 기준: doc/reference/contact.html (.legal-page/.lp-email — globals.css 이식됨)
 *
 * M9: 문의 이메일·사이트명을 settings.businessInfo·branding 에서 동적으로 읽는다(폴백 유지).
 */

import type { Metadata } from "next";
import { getSiteName, getSiteBranding } from "@/lib/site";
import { getPublicSettings } from "@/lib/api";

/** 미설정·fetch 실패 시 문의 이메일 폴백. */
const FALLBACK_EMAIL = "contact@wowinfo.example";

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: `문의하기 — ${siteName}`,
    robots: { index: true, follow: true },
  };
}

export default async function ContactPage() {
  const [branding, settings] = await Promise.all([
    getSiteBranding(),
    getPublicSettings().catch(() => null),
  ]);
  const siteName = branding.nameKo;
  const contactEmail = settings?.businessInfo?.email || FALLBACK_EMAIL;

  return (
    <main className="legal-page">
      <div className="lp-head">
        <h1>문의하기</h1>
        <p className="lp-sub">
          〈{siteName}〉에 궁금한 점이나 제안할 내용이 있으신가요? 아래
          이메일로 보내주시면 확인 후 답변드리겠습니다.
        </p>
      </div>

      <h2>이메일 문의</h2>
      <p>
        <strong>이메일</strong>:{" "}
        <a className="lp-email" href={`mailto:${contactEmail}`}>
          {contactEmail}
        </a>
      </p>
      <p>
        문의를 보내실 때 아래 내용을 함께 적어주시면 더 빠르게 도와드릴 수
        있습니다.
      </p>
      <ul>
        <li>문의 유형 (일반 문의 / 광고·제휴 제안 / 콘텐츠 정정·삭제 요청 / 기타)</li>
        <li>구체적인 문의 내용</li>
        <li>관련 콘텐츠가 있다면 해당 페이지 주소(URL)</li>
      </ul>

      <h2>문의 유형 안내</h2>
      <ul>
        <li>
          <strong>일반 문의</strong>: 사이트 및 콘텐츠에 대한 질문
        </li>
        <li>
          <strong>광고·제휴 제안</strong>: 광고 게재, 제휴 마케팅 등 비즈니스 문의
        </li>
        <li>
          <strong>콘텐츠 정정·삭제 요청</strong>: 콘텐츠의 오류 정정 또는
          권리 침해에 따른 게시 중단 요청
        </li>
      </ul>

      <h2>개인정보 처리 안내</h2>
      <p>
        이메일로 문의를 보내시면 회신을 위해 이메일 주소와 문의 내용이
        처리됩니다. 자세한 사항은{" "}
        <a href="/privacy">개인정보처리방침</a>을 참고해 주세요.
      </p>
    </main>
  );
}
