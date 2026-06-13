/*
 * 접이식 설정 패널 (M6 — T6.20, 레퍼런스 .panel). controlled-uncontrolled 혼합 —
 * defaultOpen 으로 초기 상태만 받고 내부 토글한다.
 */
"use client";

import { useState, type ReactNode } from "react";
import { IconChevronDown } from "@/components/admin";

export function Panel({
  title,
  icon,
  defaultOpen = false,
  children,
}: {
  title: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`panel${open ? " open" : ""}`}>
      <div
        className="panel-head"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((o) => !o);
          }
        }}
      >
        {icon}
        {title}
        <span className="chev"><IconChevronDown /></span>
      </div>
      <div className="panel-body">{children}</div>
    </div>
  );
}
