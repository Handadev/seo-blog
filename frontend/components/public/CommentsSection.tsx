"use client";
/*
 * 댓글 섹션 — Cusdis 임베드 (자체 DB 불필요·외부 호스팅).
 *
 * base_concept 7.5 "정적 페이지 + 동적 섬"과 동일 결: 글 상세는 ISR로 박혀 캐시 시간이 길어도,
 * 댓글은 이 클라이언트 컴포넌트가 마운트 시 Cusdis 위젯(iframe)을 띄워 항상 최신 스레드를 보여준다.
 * 댓글 데이터는 전부 Cusdis(클라우드 또는 셀프호스트) 쪽에 저장되므로 우리 백엔드/DB는 손대지 않는다.
 *
 * 식별자(I-9): data-page-id = post.slug (영속 식별자). slug 가 바뀌면(글 이동 등) 스레드도 갈린다 —
 * 옛 slug 301 매핑(T3.12)을 쓰는 운영에선 slug 안정성에 의존한다.
 *
 * 설정(env): NEXT_PUBLIC_CUSDIS_APP_ID 가 있어야 렌더된다(미설정 시 null — 댓글 영역 자체 미노출).
 *  - NEXT_PUBLIC_CUSDIS_APP_ID: Cusdis 대시보드의 website appId.
 *  - NEXT_PUBLIC_CUSDIS_HOST   : 셀프호스트 시 인스턴스 URL(미설정 시 https://cusdis.com).
 *  둘 다 NEXT_PUBLIC_ (빌드타임 인라인) — 공개값이라 노출돼도 무해(appId 는 비밀이 아님).
 *
 * 테마(screen-spec §3.4): 사이트는 <html data-theme="light|dark"> 로 테마를 관리한다(ThemeScript/Toggle).
 * Cusdis 위젯도 같은 테마를 따르도록 초기 data-theme 를 주입하고, 토글로 data-theme 가 바뀌면
 * MutationObserver 가 window.CUSDIS.setTheme() 로 위젯 테마를 동기화한다.
 */
import { useEffect } from "react";

const HOST = process.env.NEXT_PUBLIC_CUSDIS_HOST ?? "https://cusdis.com";
const APP_ID = process.env.NEXT_PUBLIC_CUSDIS_APP_ID ?? "";

/** Cusdis 위젯 전역 — 스크립트 로드 후 window 에 붙는다(초기 렌더·테마 갱신용). */
declare global {
  interface Window {
    CUSDIS?: {
      initial?: () => void;
      setTheme?: (theme: "light" | "dark" | "auto") => void;
    };
  }
}

/** 현재 사이트 테마(<html data-theme>) — SSR/첫 페인트 전엔 light 로 둔다(서버 스냅샷과 일치). */
function currentTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function CommentsSection({
  slug,
  title,
  url,
}: {
  slug: string;
  title: string;
  url: string;
}) {
  // 스크립트 1회 주입 + slug 변경 시(클라 네비게이션) 스레드 재렌더.
  useEffect(() => {
    if (!APP_ID) return;
    const src = `${HOST.replace(/\/$/, "")}/js/cusdis.es.js`;
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-cusdis="1"]`,
    );
    if (!existing) {
      // 첫 로드 — 스크립트가 onload 시 페이지의 #cusdis_thread 를 찾아 자동 렌더한다.
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.defer = true;
      script.dataset.cusdis = "1";
      document.body.appendChild(script);
    } else {
      // 이미 로드됨(다른 글에서 넘어옴) — 새 page-id 로 스레드를 다시 그린다.
      // 로딩 중이면 CUSDIS 미정의일 수 있으나, 완료 시 현재 div 를 렌더하므로 무해.
      window.CUSDIS?.initial?.();
    }
  }, [slug]);

  // 테마 동기화 — <html data-theme> 변경(토글)을 감지해 위젯 테마를 맞춘다.
  useEffect(() => {
    if (!APP_ID) return;
    const observer = new MutationObserver(() => {
      window.CUSDIS?.setTheme?.(currentTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  // appId 미설정이면 댓글 영역 자체를 노출하지 않는다(설정 누락 시 빈 헤딩 방지).
  if (!APP_ID) return null;

  return (
    <section className="comments" style={{ marginTop: 40 }}>
      <hr className="hr" />
      <div className="section-head" style={{ marginTop: 34 }}>
        <h2>댓글</h2>
      </div>
      {/* Cusdis 마운트 지점 — 스크립트가 이 id 를 찾아 iframe 위젯을 주입한다. */}
      <div
        id="cusdis_thread"
        data-host={HOST}
        data-app-id={APP_ID}
        data-page-id={slug}
        data-page-url={url}
        data-page-title={title}
        data-theme={currentTheme()}
      />
    </section>
  );
}
