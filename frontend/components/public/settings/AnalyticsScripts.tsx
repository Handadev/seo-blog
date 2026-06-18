"use client";
/*
 * 애널리틱스 주입 — 클라이언트 컴포넌트 (T7.12 · base_concept 11장 "JS 스니펫 방식" · X-24).
 *
 * GA4(gtag.js)·Microsoft Clarity 를 관리자 설정의 ID 로부터 표준 스니펫을 생성해 next/script 로 주입한다
 * (base_concept 611: 애널리틱스는 afterInteractive/lazyOnload 지연 로드로 초기 렌더 방해 최소화).
 *
 * excludeAdmin(X-24): true/미설정(null) 이면 **관리자 세션에서 추적 미주입**(fail-safe 기본 ON, false 만 opt-out).
 * access_token 은 HttpOnly·Path=/api 라 공개
 * 문서 요청에 실리지도, JS 로 읽히지도 않는다. 관리자 로그인 시 함께 발급되는 csrf_token 은 non-HttpOnly·
 * Path=/ 세션 쿠키(로그아웃 시 만료)라 공개 페이지에서 JS 로 읽을 수 있는 유일한 관리자 세션 신호다 →
 * 그 존재로 관리자 여부를 판정해 추적을 건너뛴다. 클라이언트 판정이라 정적 캐시(레이아웃)를 깨지 않는다.
 *
 * 관리자 세션 신호는 React 밖의 외부 상태(document.cookie)라 useSyncExternalStore 로 읽는다 — SSR/첫 렌더
 * 에선 "미결정(서버 스냅샷)"으로 미주입하고, 하이드레이션 후 클라이언트 스냅샷으로 평가한다(이펙트 내 setState
 * 없이 하이드레이션 안전). 애널리틱스는 SEO 와 무관(크롤러가 실행 안 함)하므로 마운트 후 주입이어도 무방하다.
 */
import Script from "next/script";
import { useSyncExternalStore } from "react";

import type { AnalyticsConfig } from "@/lib/types";

/** 관리자 세션 신호 쿠키 — AuthCookies.CSRF(non-HttpOnly·Path=/). 존재 시 관리자 브라우징으로 본다. */
const ADMIN_SESSION_COOKIE = "csrf_token";

/** 외부 상태(cookie) 구독 — 쿠키 변경 이벤트는 없으므로 no-op 구독(마운트 시 1회 스냅샷이면 충분). */
function subscribe(): () => void {
  return () => {};
}

/** 클라이언트 스냅샷 — 관리자 세션 쿠키 보유 여부. */
function getClientSnapshot(): boolean {
  return document.cookie
    .split(";")
    .some((c) => c.trim().startsWith(`${ADMIN_SESSION_COOKIE}=`));
}

/** 서버 스냅샷 — 서버에선 관리자 여부를 알 수 없어 "관리자 아님"으로 둔다(주입은 클라 평가 후 확정). */
function getServerSnapshot(): boolean {
  return false;
}

export function AnalyticsScripts({
  analytics,
}: {
  analytics: AnalyticsConfig | null;
}) {
  // 하이드레이션 후 클라이언트 스냅샷으로 전환된다(서버/첫 렌더는 false).
  const adminSession = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  if (!analytics) return null;
  // excludeAdmin 미설정(null)은 안전하게 ON 기본 — 관리자 세션이면 추적 미주입(spec fail-safe, X-24).
  if ((analytics.excludeAdmin ?? true) && adminSession) return null;

  const ga4 = analytics.ga4?.trim();
  const clarity = analytics.clarity?.trim();
  if (!ga4 && !clarity) return null;

  // inline <script> 본문에 값을 박을 때 `<` 를 < 로 이스케이프해 </script> 조기 종료
  // (스크립트 컨텍스트 탈출)를 차단한다. 백엔드 검증(GA4/Clarity 정규식)이 1차 방어이고, 이는
  // 심층방어 2차 — JSON.stringify 만으로는 `</script>` 를 막지 못한다(M2).
  const enc = (s: string) => JSON.stringify(s).replace(/</g, "\\u003c");

  return (
    <>
      {ga4 ? (
        <>
          <Script
            id="ga4-src"
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`}
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${enc(
              ga4,
            )});`}
          </Script>
        </>
      ) : null}
      {clarity ? (
        <Script id="ms-clarity" strategy="lazyOnload">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${enc(
            clarity,
          )});`}
        </Script>
      ) : null}
    </>
  );
}
