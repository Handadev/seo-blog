/*
 * 개인정보처리방침 페이지 (T4.9 — SSG 정적).
 *
 * 콘텐츠 소스: doc/legal/privacy-policy.md
 * 시각 기준: doc/reference/privacy.html (.legal-page/.lp-head/.lp-sub/.lp-meta — globals.css 이식됨)
 *
 * placeholder 는 아래 상수로 대체(임의 운영값 — 실 사업자 등록 전 교체 필요).
 */

import type { Metadata } from "next";
import { getSiteName } from "@/lib/site";
import { getPublicSettings } from "@/lib/api";

// ── 임의 운영 placeholder 상수 (실 등록 후 교체) ──────────────────────────
/** 시행일·최종 개정일 (임의값: 2026-06-13 기준) */
const EFFECTIVE_DATE = "2026. 6. 13.";
/** 문의 보유 기간 */
const INQUIRY_RETENTION = "1년";
/** 호스팅/인프라 수탁업체 — 없으면 대체 문구 사용 */
const HOSTING_VENDOR: string | null = null; // null → 위탁 없음 대체 문구
/** 개인정보 보호책임자 폴백(businessInfo.privacyOfficer 미설정 시). */
const FALLBACK_OFFICER = "강편집";
/** 문의 이메일 폴백(businessInfo.email 미설정 시). */
const FALLBACK_EMAIL = "contact@wowinfo.example";
// ─────────────────────────────────────────────────────────────────────────────

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: `개인정보처리방침 — ${siteName}`,
    robots: { index: true, follow: true },
  };
}

export default async function PrivacyPage() {
  const [siteName, settings] = await Promise.all([
    getSiteName(),
    getPublicSettings().catch(() => null),
  ]);
  // M9.2: 보호책임자·문의 이메일을 사업자 정보에서 동적으로(미설정 시 폴백).
  const privacyOfficer =
    settings?.businessInfo?.privacyOfficer || FALLBACK_OFFICER;
  const contactEmail = settings?.businessInfo?.email || FALLBACK_EMAIL;

  return (
    <main className="legal-page">
      <div className="lp-head">
        <h1>개인정보처리방침</h1>
        <p className="lp-sub">
          〈{siteName}〉(이하 &apos;사이트&apos;)는 「개인정보 보호법」 제30조에 따라
          정보주체의 개인정보를 보호하고 이와 관련한 고충을 신속하게 처리할 수
          있도록 다음과 같이 개인정보처리방침을 수립·공개합니다.
        </p>
        <p className="lp-meta">
          시행일: {EFFECTIVE_DATE} · 최종 개정일: {EFFECTIVE_DATE}
        </p>
      </div>

      <blockquote>
        본 사이트는 회원가입 절차가 없으며, 별도의 입력 폼을 통해 개인정보를
        수집하지 않습니다. 사이트에서 이루어지는 개인정보 처리는 ① 광고·통계
        목적의 자동 수집(쿠키·행태정보)과 ② 이용자가 자발적으로 보낸 이메일
        문의의 응대로 한정됩니다.
      </blockquote>

      <h2>1. 개인정보의 처리 목적</h2>
      <p>
        사이트는 다음의 목적을 위하여 개인정보를 처리하며, 목적 이외의 용도로는
        이용하지 않습니다. 이용 목적이 변경되는 경우에는 「개인정보 보호법」에
        따라 별도의 동의를 받는 등 필요한 조치를 이행합니다.
      </p>
      <ul>
        <li>
          <strong>서비스 이용 통계 분석 및 개선</strong> — Google Analytics를
          통한 방문·이용 통계 분석
        </li>
        <li>
          <strong>관심 기반 맞춤형 광고 게재</strong> — Google AdSense를 통한
          광고 제공
        </li>
        <li>
          <strong>문의 응대</strong> — 이용자가 이메일로 보낸 문의에 대한 확인
          및 회신
        </li>
      </ul>

      <h2>2. 처리하는 개인정보의 항목</h2>
      <p>
        <strong>가. 자동으로 수집되는 정보</strong>
        <br />
        사이트 이용 과정에서 아래 정보가 자동으로 생성·수집될 수 있습니다.
      </p>
      <ul>
        <li>IP주소, 쿠키, 서비스 이용 기록, 방문 일시, 기기 정보(OS·브라우저 종류 등)</li>
      </ul>
      <p>
        <strong>나. 이메일 문의 시 처리되는 정보</strong>
        <br />
        이용자가 사이트에 안내된 이메일 주소로 자발적으로 문의를 보내는 경우,
        회신을 위해 아래 정보가 처리됩니다.
      </p>
      <ul>
        <li>이메일 주소, 문의 내용(이용자가 본문에 기재한 정보)</li>
      </ul>

      <h2>3. 개인정보의 처리 및 보유 기간</h2>
      <p>
        사이트는 법령에 따른 보유·이용 기간 또는 정보주체로부터 동의받은
        보유·이용 기간 내에서 개인정보를 처리·보유합니다.
      </p>
      <ul>
        <li>
          <strong>자동 수집 정보(쿠키·행태정보·통계)</strong>: 수집·이용
          동의일(사이트 방문 시점)로부터 해당 목적 달성 시까지. Google
          Analytics·Google AdSense를 통해 처리되는 정보의 보유 기간은 Google의
          정책에 따릅니다.
        </li>
        <li>
          <strong>이메일 문의 관련 정보</strong>: 문의 응대 완료 후{" "}
          {INQUIRY_RETENTION}간 보관 후 파기 (관련 분쟁 대응 목적, 기간은 운영
          정책에 맞게 조정)
        </li>
      </ul>

      <h2>4. 개인정보의 파기 절차 및 방법</h2>
      <ul>
        <li>
          <strong>파기 절차</strong>: 보유 기간이 경과하거나 처리 목적이 달성되어
          개인정보가 불필요하게 된 경우 지체 없이 파기합니다.
        </li>
        <li>
          <strong>파기 방법</strong>: 전자적 파일 형태의 정보는 복구·재생이
          불가능한 방법으로 영구 삭제하며, 종이 문서는 분쇄하거나 소각합니다.
        </li>
      </ul>

      <h2>5. 개인정보의 제3자 제공</h2>
      <p>
        사이트는 정보주체의 개인정보를 제3자에게 제공하지 않습니다. 다만, 광고·통계
        목적으로 제3자(Google 등)가 쿠키 등을 통해 행태정보를 수집하는 경우가
        있으며, 이에 관한 사항은 &apos;7. 개인정보의 국외 이전&apos; 및 &apos;9. 제3자
        행태정보의 수집·이용 및 거부&apos;에서 안내합니다.
      </p>

      <h2>6. 개인정보 처리업무의 위탁</h2>
      {HOSTING_VENDOR ? (
        <>
          <p>
            사이트는 원활한 서비스 제공을 위해 아래와 같이 개인정보 처리업무를
            위탁하고 있습니다. 위탁계약 체결 시 「개인정보 보호법」 제26조에
            따라 수탁자가 개인정보를 안전하게 처리하도록 관리·감독합니다.
          </p>
          <table>
            <thead>
              <tr>
                <th>수탁자</th>
                <th>위탁 업무</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{HOSTING_VENDOR}</td>
                <td>사이트 운영을 위한 서버 호스팅 및 유지관리</td>
              </tr>
            </tbody>
          </table>
        </>
      ) : (
        <p>사이트는 개인정보 처리업무를 외부에 위탁하지 않습니다.</p>
      )}

      <h2>7. 개인정보의 국외 이전</h2>
      <p>
        사이트는 Google Analytics 및 Google AdSense 서비스 이용 과정에서 아래와
        같이 개인정보(쿠키·온라인 식별자 등)가 국외로 이전될 수 있습니다.
      </p>
      <table>
        <thead>
          <tr>
            <th>이전받는 자</th>
            <th>이전 국가</th>
            <th>이전 항목</th>
            <th>이전 일시 및 방법</th>
            <th>이전 목적</th>
            <th>보유·이용 기간</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Google LLC</td>
            <td>미국</td>
            <td>쿠키, 온라인 식별자, 서비스 이용·방문 기록</td>
            <td>서비스 이용 시 통신망을 통한 전송</td>
            <td>통계 분석 및 맞춤형 광고 제공</td>
            <td>Google의 정책에 따름</td>
          </tr>
        </tbody>
      </table>
      <blockquote>
        이전받는 자의 연락처 및 처리 정책은 Google 개인정보처리방침
        (policies.google.com/privacy)에서 확인할 수 있습니다.
      </blockquote>

      <h2>8. 쿠키 등 개인정보 자동 수집 장치의 설치·운영 및 거부</h2>
      <p>
        ① 사이트는 이용자에게 개별적인 서비스와 편의를 제공하기 위해 이용정보를
        저장하고 수시로 불러오는 &apos;쿠키(cookie)&apos;를 사용합니다.
      </p>
      <p>
        ② 쿠키는 웹사이트 운영에 이용되는 서버(http)가 이용자의 브라우저에
        보내는 소량의 정보로서, 이용자의 컴퓨터 또는 모바일 기기에 저장되며
        사이트 접속 시 이용자의 브라우저에서 서버로 자동 전송됩니다.
      </p>
      <p>
        ③ 이용자는 브라우저 옵션 설정을 통해 쿠키 저장을 거부할 수 있습니다.
        다만 쿠키 저장을 거부할 경우 일부 서비스 이용에 제한이 있을 수 있습니다.
      </p>
      <p>
        <strong>▶ 웹 브라우저에서 쿠키 차단 방법</strong>
      </p>
      <ul>
        <li>크롬(Chrome): 오른쪽 상단 ⋮ 선택 〉 새 시크릿 창 (단축키 Ctrl+Shift+N)</li>
        <li>엣지(Edge): 오른쪽 상단 ··· 선택 〉 새 InPrivate 창 (단축키 Ctrl+Shift+N)</li>
      </ul>
      <p>
        <strong>▶ 모바일 브라우저에서 쿠키 차단 방법</strong>
      </p>
      <ul>
        <li>크롬(Chrome): 오른쪽 상단 ⋮ 선택 〉 새 시크릿 탭</li>
        <li>사파리(Safari): 기기 설정 〉 앱 〉 Safari 〉 고급 〉 모든 쿠키 차단</li>
        <li>삼성 인터넷: 브라우저 아래쪽 &apos;탭&apos; 아이콘 선택 〉 비밀모드 켜기 〉 시작</li>
      </ul>

      <h2>9. 제3자 행태정보의 수집·이용 및 거부</h2>
      <p>
        사이트는 이용자에게 최적화된 맞춤형 서비스 및 온라인 맞춤형 광고 등을
        제공하기 위하여, 제3자가 쿠키·광고식별자 등을 통해 행태정보를 수집하도록
        허용하고 있습니다.
      </p>
      <table>
        <thead>
          <tr>
            <th>행태정보를 수집·처리하는 사업자</th>
            <th>수집 항목</th>
            <th>수집 목적</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Google LLC (AdSense)</td>
            <td>웹사이트 방문·검색 이력, 브라우저 정보</td>
            <td>관심 기반 맞춤형 광고 게재</td>
          </tr>
          <tr>
            <td>Google LLC (Analytics)</td>
            <td>웹사이트 방문·이용 이력</td>
            <td>서비스 이용 통계 분석</td>
          </tr>
        </tbody>
      </table>
      <p>
        사이트는 맞춤형 광고 등에 필요한 최소한의 행태정보만을 수집하며,
        사상·신념·병력 등 개인의 권리·이익이나 사생활을 침해할 우려가 있는
        민감한 행태정보는 수집하지 않습니다.
      </p>
      <p>
        <strong>▶ 맞춤형 광고 및 행태정보 수집 거부 방법</strong>
      </p>
      <ul>
        <li>
          <strong>Google 광고 설정</strong>: Google 계정의 광고
          설정(myadcenter.google.com)에서 맞춤형 광고를 해제할 수 있습니다.
        </li>
        <li>
          <strong>Google Analytics 차단</strong>: Google Analytics 차단 브라우저
          부가기능(tools.google.com/dlpage/gaoptout)을 설치하여 거부할 수
          있습니다.
        </li>
        <li>
          <strong>웹 브라우저 제3자 쿠키 차단</strong>:
          <ul>
            <li>크롬: ⋮ 〉 설정 〉 「개인정보 보호 및 보안」 〉 「서드파티 쿠키 차단」 선택</li>
            <li>엣지: ··· 〉 설정 〉 「개인정보, 검색 및 서비스」 〉 추적 방지 또는 「타사 쿠키 차단」 선택</li>
          </ul>
        </li>
        <li>
          <strong>스마트폰 광고식별자 차단</strong>:
          <ul>
            <li>안드로이드: 설정 〉 보안 및 개인정보 보호 〉 개인정보 보호 〉 광고 〉 광고 ID 재설정 또는 삭제</li>
            <li>아이폰: 설정 〉 개인정보 보호 및 보안 〉 추적 〉 앱 추적 허용 해제</li>
          </ul>
        </li>
      </ul>

      <h2>10. 개인정보의 안전성 확보조치</h2>
      <p>사이트는 개인정보의 안전성 확보를 위해 다음과 같은 조치를 취하고 있습니다.</p>
      <ul>
        <li><strong>관리적 조치</strong>: 내부관리계획 수립·시행, 개인정보 취급 최소화</li>
        <li>
          <strong>기술적 조치</strong>: 개인정보처리시스템 접근권한 관리,
          접속기록 보관, 보안 프로그램 설치 및 갱신
        </li>
        <li><strong>물리적 조치</strong>: 개인정보가 보관된 자료의 접근 통제</li>
      </ul>

      <h2>11. 정보주체와 법정대리인의 권리·의무 및 행사 방법</h2>
      <p>① 정보주체는 사이트에 대해 언제든지 개인정보 열람·정정·삭제·처리정지를 요구할 수 있습니다.</p>
      <p>
        ② 권리 행사는 사이트에 안내된 문의 이메일을 통해 할 수 있으며, 사이트는
        지체 없이 조치합니다.
      </p>
      <p>
        ③ 정보주체가 개인정보의 오류 등에 대한 정정·삭제를 요구한 경우,
        사이트는 정정·삭제를 완료할 때까지 해당 개인정보를 이용하거나 제공하지
        않습니다.
      </p>
      <p>
        ④ 권리 행사는 법정대리인이나 위임을 받은 자를 통하여 할 수 있으며, 이
        경우 위임장을 제출해야 합니다.
      </p>

      <h2>12. 개인정보 보호책임자 및 열람청구 부서</h2>
      <p>
        사이트는 개인정보 처리에 관한 업무를 총괄해서 책임지고, 개인정보
        처리와 관련한 정보주체의 문의·불만 처리·피해 구제 등을 위하여 아래와
        같이 개인정보 보호책임자를 지정하고 있습니다.
      </p>
      <ul>
        <li>개인정보 보호책임자: {privacyOfficer}</li>
        <li>연락처(이메일): <a href={`mailto:${contactEmail}`}>{contactEmail}</a></li>
      </ul>
      <p>
        정보주체는 사이트의 서비스를 이용하면서 발생한 모든 개인정보 보호 관련
        문의·불만·피해 구제 등에 관한 사항을 위 연락처로 문의할 수 있으며,
        사이트는 지체 없이 답변·처리합니다.
      </p>

      <h2>13. 권익침해 구제 방법</h2>
      <p>
        정보주체는 개인정보 침해로 인한 구제를 받기 위하여 아래 기관에 분쟁
        해결이나 상담 등을 신청할 수 있습니다.
      </p>
      <ul>
        <li>개인정보분쟁조정위원회: (국번 없이) 1833-6972 / www.kopico.go.kr</li>
        <li>개인정보침해신고센터: (국번 없이) 118 / privacy.kisa.or.kr</li>
        <li>대검찰청 사이버수사과: (국번 없이) 1301 / www.spo.go.kr</li>
        <li>경찰청 사이버수사국: (국번 없이) 182 / ecrm.police.go.kr</li>
      </ul>

      <h2>14. 개인정보 처리방침의 변경</h2>
      <p>
        이 개인정보처리방침은 시행일로부터 적용되며, 법령 및 방침에 따른 변경
        내용의 추가·삭제 및 정정이 있는 경우에는 변경사항의 시행 7일 전부터
        사이트 공지를 통하여 고지합니다.
      </p>
      <table>
        <thead>
          <tr>
            <th>버전</th>
            <th>시행일</th>
            <th>주요 변경 내용</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>v1.0</td>
            <td>{EFFECTIVE_DATE}</td>
            <td>최초 제정</td>
          </tr>
        </tbody>
      </table>
    </main>
  );
}
