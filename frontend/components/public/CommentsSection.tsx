"use client";
/*
 * 댓글 섹션 — Remark42 셀프호스트 임베드 (자체 DB·DB서버 없이 BoltDB 파일에 저장).
 *
 * base_concept 7.5 "정적 페이지 + 동적 섬"과 동일 결: 글 상세는 ISR로 박혀 캐시 시간이 길어도,
 * 댓글은 이 클라이언트 컴포넌트가 마운트 시 Remark42 위젯을 띄워 항상 최신 스레드를 보여준다.
 * 댓글 데이터는 우리 앱 DB(Postgres)가 아니라, 공유 Remark42 컨테이너의 BoltDB 파일에 저장된다
 * (docker-compose.comments.yml). 블로그(브랜드)별 격리는 site_id 단위.
 *
 * 설정 주입(멀티브랜드): host·siteId 는 서버 컴포넌트가 서버 런타임 env(REMARK42_HOST·
 * REMARK42_SITE_ID)에서 읽어 props 로 내려준다(NEXT_PUBLIC_ 빌드 인라인 회피 — SITE_URL 과 동일
 * 패턴). 덕분에 frontend 이미지 1벌을 전 브랜드가 공유하고 .env 의 site_id 만 달리하면 된다.
 *  - host  : 댓글 서버 공개 URL(예: https://comments.wow-infos.com). 비면 댓글 영역 미노출.
 *  - siteId: 이 브랜드의 Remark42 site_id. 비면 미노출.
 *  - url   : 스레드 식별자(canonical 우선). slug 가 바뀌어도 canonical 이 같으면 스레드 유지.
 *
 * 테마(screen-spec §3.4): 사이트는 <html data-theme="light|dark"> 로 테마를 관리한다.
 * Remark42 위젯도 같은 테마로 초기화하고, 토글로 data-theme 가 바뀌면 MutationObserver 가
 * window.REMARK42.changeTheme() 로 위젯 테마를 동기화한다.
 */
import { useEffect } from "react";

/** Remark42 위젯 전역 — embed.js 로드 후 window 에 붙는다(테마 변경·정리용). */
declare global {
  interface Window {
    remark_config?: Record<string, unknown>;
    REMARK42?: {
      changeTheme?: (theme: "light" | "dark") => void;
      destroy?: () => void;
    };
  }
}

/** 현재 사이트 테마(<html data-theme>) — SSR/첫 페인트 전엔 light 로 둔다. */
function currentTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function CommentsSection({
  host,
  siteId,
  url,
}: {
  host: string;
  siteId: string;
  url: string;
}) {
  const enabled = Boolean(host && siteId);

  // 위젯 마운트 — url(=page 식별자) 변경 시(클라 네비게이션) 정리 후 다시 마운트.
  useEffect(() => {
    if (!enabled) return;
    const base = host.replace(/\/$/, "");
    window.remark_config = {
      host: base,
      site_id: siteId,
      url, // 스레드 식별자 — canonical 절대 URL
      components: ["embed"],
      theme: currentTheme(),
      locale: "ko",
    };
    // 이전 위젯이 남아 있으면 정리(다른 글에서 넘어온 경우).
    window.REMARK42?.destroy?.();
    // 새 <script> 요소를 매번 만들어 붙이면 embed.js 가 재실행돼 현재 remark_config 로 다시 마운트된다.
    const script = document.createElement("script");
    script.src = `${base}/web/embed.js`;
    script.defer = true;
    document.body.appendChild(script);
    return () => {
      window.REMARK42?.destroy?.();
      script.remove();
    };
  }, [enabled, host, siteId, url]);

  // 테마 동기화 — <html data-theme> 토글 감지 → 위젯 테마 변경(재마운트 없이).
  useEffect(() => {
    if (!enabled) return;
    const observer = new MutationObserver(() => {
      window.REMARK42?.changeTheme?.(currentTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, [enabled]);

  // host/site_id 미설정이면 댓글 영역 자체를 노출하지 않는다(설정 누락 시 빈 헤딩 방지).
  if (!enabled) return null;

  return (
    <section className="comments" style={{ marginTop: 40 }}>
      <hr className="hr" />
      <div className="section-head" style={{ marginTop: 34 }}>
        <h2>댓글</h2>
      </div>
      {/* Remark42 마운트 지점 — embed.js 가 이 노드에 위젯(iframe)을 주입한다. */}
      <div id="remark42" />
    </section>
  );
}
