/*
 * 본문 자동 목차(M26) — reference/assets/app.js 이식.
 *
 * items 는 서버(buildToc)에서 계산돼 props 로 온다 → 이 컴포넌트는 client 지만 SSR 시에도
 * 마크업이 초기 HTML 에 포함된다(레이아웃 시프트 없음·no-JS 앵커 이동 가능). 하이드레이션 후:
 *   · 접기/펼치기(data-open) · 헤더 높이 보정 스무스 스크롤 · 스크롤 위치 하이라이트(scrollspy)
 *   · 최초 진입 시 URL 해시가 있으면 보정 위치로 이동
 * 헤딩 id 는 본문 HTML(ProseBody) 에 이미 주입돼 있어 document.getElementById 로 참조한다.
 */
"use client";

import { useEffect, useState } from "react";
import type { TocItem } from "@/lib/toc";

/** sticky 헤더(.site-header) 높이 + 여유 → 앵커 이동/스크롤스파이 기준선 오프셋. */
function headerOffset(): number {
  const hdr = document.querySelector(".site-header");
  const h = hdr ? hdr.getBoundingClientRect().height : 0;
  return h + 14;
}

/** 헤딩 요소로 헤더 높이 보정 스무스 스크롤(reduced-motion 존중). */
function scrollToEl(el: HTMLElement): void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const y = window.scrollY + el.getBoundingClientRect().top - headerOffset();
  window.scrollTo({ top: Math.max(0, y), behavior: reduce ? "auto" : "smooth" });
}

export function PostToc({ items }: { items: TocItem[] }) {
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (items.length < 2) return;
    // 본문에 주입된 id 로 실제 헤딩 요소 확보(누락분은 제외).
    const heads = items
      .map((it) => document.getElementById(it.id))
      .filter((el): el is HTMLElement => el != null);
    if (heads.length < 2) return;

    let ticking = false;
    const update = () => {
      ticking = false;
      const line = headerOffset() + 12;
      let a = 0;
      for (let k = 0; k < heads.length; k++) {
        if (heads[k].getBoundingClientRect().top - line <= 0) a = k;
        else break;
      }
      // 페이지 최하단이면 마지막 항목 강제 활성화.
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 4) {
        a = heads.length - 1;
      }
      setActive(a);
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();

    // 최초 진입 시 URL 해시 → 보정 위치로 이동(레이아웃 안정 후).
    let hashTimer: ReturnType<typeof setTimeout> | undefined;
    if (location.hash) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) hashTimer = setTimeout(() => scrollToEl(target), 60);
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (hashTimer) clearTimeout(hashTimer);
    };
  }, [items]);

  if (items.length < 2) return null;

  const onItemClick = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    scrollToEl(el);
    if (history.replaceState) history.replaceState(null, "", `#${id}`);
  };

  return (
    <nav className="toc" aria-label="목차" data-open={open ? "true" : "false"}>
      <button
        className="toc-head"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="toc-ico">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
          </svg>
        </span>
        <span className="toc-title">목차</span>
        <span className="toc-count">{items.length}</span>
        <span className="toc-chev">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>
      <div className="toc-body">
        <div className="toc-inner">
          <ol className="toc-list">
            {items.map((it, i) => (
              <li
                key={it.id}
                className={`toc-item lvl-${it.level}${i === active ? " active" : ""}`}
                data-for={it.id}
              >
                <a href={`#${it.id}`} onClick={(e) => onItemClick(e, it.id)}>
                  <span className="toc-num">{it.num}</span>
                  <span className="toc-label">{it.text}</span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </nav>
  );
}
