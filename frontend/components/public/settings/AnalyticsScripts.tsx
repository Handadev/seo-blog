/*
 * 애널리틱스 주입 — **서버 렌더** 컴포넌트 (T7.12 · base_concept 11장 "JS 스니펫 방식" · X-24).
 *
 * GA4(gtag.js)·Microsoft Clarity 를 관리자 설정의 ID 로부터 표준 스니펫을 생성해 <head> 에 **실제 <script>
 * 태그로 서버 렌더**한다. gtag.js 로더(<script async src>)는 React 19 가 <head> 로 호이스트하므로 정적 HTML
 * (SSR 문서)에 그대로 실려 **구글 태그 감지·크롤러가 인식**한다. (이전 next/script afterInteractive 방식은
 * 하이드레이션 후 클라이언트 주입이라 정적 HTML 엔 preload 링크만 남아 구글 감지가 실패했다.)
 *
 * excludeAdmin(X-24): true/미설정(null) 이면 **관리자 세션에서 추적 미실행**(fail-safe 기본 ON, false 만 opt-out).
 * access_token 은 HttpOnly·Path=/api 라 공개 문서/JS 에서 안 보이고, 함께 발급되는 csrf_token 은 non-HttpOnly·
 * Path=/ 세션 쿠키(로그아웃 시 만료)라 공개 페이지 JS 로 읽을 수 있는 유일한 관리자 세션 신호다. 서버에서
 * 쿠키를 읽으면 정적 캐시(레이아웃)가 깨지므로, 태그는 항상 렌더하되 인라인 스크립트 **실행 시점에
 * document.cookie 로 관리자 여부를 판정**해 gtag('config')/Clarity 부트스트랩을 건너뛴다(정적 캐시 유지).
 * → 구글 크롤러(비로그인)·일반 방문자는 추적, 관리자만 미집계. gtag.js 로더 자체는 config 없이는 집계를
 * 발생시키지 않으므로 관리자에게 로드돼도 무해하다.
 */
import type { AnalyticsConfig } from "@/lib/types";

/** 관리자 세션 신호 쿠키 — AuthCookies.CSRF(non-HttpOnly·Path=/). 존재 시 관리자 브라우징으로 본다. */
const ADMIN_SESSION_COOKIE = "csrf_token";

/**
 * inline <script> 본문에 값을 박을 때 `<` 를 < 로 이스케이프해 </script> 조기 종료(스크립트 컨텍스트
 * 탈출)를 차단한다. 백엔드 검증(GA4/Clarity 정규식)이 1차 방어이고, 이는 심층방어 2차 — JSON.stringify
 * 만으로는 </script> 를 막지 못한다(M2).
 */
function enc(s: string): string {
  return JSON.stringify(s).replace(/</g, "\\u003c");
}

export function AnalyticsScripts({
  analytics,
}: {
  analytics: AnalyticsConfig | null;
}) {
  if (!analytics) return null;

  const ga4 = analytics.ga4?.trim();
  const clarity = analytics.clarity?.trim();
  if (!ga4 && !clarity) return null;

  // excludeAdmin 미설정(null)은 안전하게 ON 기본(spec fail-safe, X-24). 켜져 있으면 관리자 세션 쿠키가 있을 때
  // 추적 실행을 건너뛰는 런타임 게이트를 인라인 스크립트에 감싼다.
  const excludeAdmin = analytics.excludeAdmin ?? true;
  const guardOpen = excludeAdmin
    ? `if(!/(^|;)\\s*${ADMIN_SESSION_COOKIE}=/.test(document.cookie)){`
    : "";
  const guardClose = excludeAdmin ? "}" : "";

  return (
    <>
      {ga4 ? (
        <>
          {/* gtag.js 로더 — React 19 가 <head> 로 호이스트(정적 HTML 포함 → 구글 감지). */}
          <script
            async
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
              ga4,
            )}`}
          />
          {/* 표준 gtag 초기화 — config 는 관리자 세션이 아닐 때만 실행(excludeAdmin). */}
          <script
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());${guardOpen}gtag('config',${enc(
                ga4,
              )});${guardClose}`,
            }}
          />
        </>
      ) : null}
      {clarity ? (
        /* MS Clarity 부트스트랩 — 관리자 세션이 아닐 때만 실행(excludeAdmin). */
        <script
          dangerouslySetInnerHTML={{
            __html: `${guardOpen}(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${enc(
              clarity,
            )});${guardClose}`,
          }}
        />
      ) : null}
    </>
  );
}
