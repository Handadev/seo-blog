/*
 * 셀렉트 (M6 — T6.15). 레퍼런스 .select(커스텀 chevron 배경) 위 얇은 래퍼.
 * 네이티브 <select> — 접근성·키보드 기본 동작 유지.
 */
"use client";

import type { SelectHTMLAttributes } from "react";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "className"> {
  options: SelectOption[];
}

export function Select({ options, ...props }: SelectProps) {
  return (
    <select className="select" {...props}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
