/*
 * 통계 안내 ⓘ 팝오버 (M26, design-brief §5). 호버 또는 클릭(고정)으로 열린다.
 * 외부 클릭·Esc 로 닫힘. 화면 밖 방지는 align="right" 로 우측 정렬(레퍼런스 .info-pop.align-right).
 */
"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export interface InfoPopoverProps {
  children: ReactNode;
  /** 우측 정렬(오른쪽 가장자리 요소용). */
  align?: "center" | "right";
  /** 접근성 라벨. */
  label?: string;
}

export function InfoPopover({ children, align = "center", label = "안내" }: InfoPopoverProps) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const popId = useId();

  useEffect(() => {
    if (!pinned) return;
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setPinned(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPinned(false);
    }
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [pinned]);

  const open = pinned || hovered;

  return (
    <span
      ref={ref}
      className="info-ic"
      tabIndex={0}
      role="button"
      aria-label={label}
      aria-expanded={open}
      aria-describedby={open ? popId : undefined}
      onClick={(e) => {
        e.stopPropagation();
        setPinned((p) => !p);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setPinned((p) => !p);
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
      <span
        id={popId}
        role="tooltip"
        className={`info-pop${align === "right" ? " align-right" : ""}${open ? " open" : ""}`}
      >
        {children}
      </span>
    </span>
  );
}
