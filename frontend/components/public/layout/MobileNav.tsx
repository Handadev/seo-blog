"use client";
/*
 * 모바일 메뉴 버튼 + 슬라이드다운 (레퍼런스 app.js toggleMenu 이식).
 *
 * menu-btn 클릭 → .mobile-menu.open 토글. 링크 클릭 시 자동 닫힘(레퍼런스 동작).
 * mobile-menu 는 position:fixed 라 DOM 위치 무관 — 버튼과 함께 한 컴포넌트로 묶어 상태 공유.
 * 데스크톱에선 globals.css 가 menu-btn·mobile-menu 를 숨긴다.
 * nav items 는 서버(SiteHeader)에서 카테고리 API 로 구성해 내려준다.
 */
import { useState } from "react";
import Link from "next/link";
import { MenuIcon } from "@/components/public/icons";

export interface NavItem {
  label: string;
  href: string;
  /** "info" = 카테고리 탭이 아닌 정보 페이지(소개·문의, M27) — 렌더 시 시각적으로 약하게 구분. */
  kind?: "info";
}

export function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="icon-btn menu-btn"
        aria-label="메뉴"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MenuIcon />
      </button>
      <div className={`mobile-menu${open ? " open" : ""}`}>
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={item.kind === "info" ? "nav-info" : undefined}
            onClick={() => setOpen(false)}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </>
  );
}
