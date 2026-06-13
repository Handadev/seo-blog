/*
 * 대시보드 통계 카드 (M6 — T6.18). 레퍼런스 .stat 구조.
 * value 가 undefined 면 로딩 스켈레톤(수치 자리) 을 보인다.
 */
"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/admin";
import { fmtNum } from "./format";

export interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: number | undefined;
  /** 수치 아래 보조 텍스트(예: "전체의 87.5%"). */
  sub?: string;
  /** 아이콘 색(CSS 색상 토큰). */
  iconColor?: string;
}

export function StatCard({ icon, label, value, sub, iconColor }: StatCardProps) {
  return (
    <div className="stat">
      <div className="top">
        <span className="ico" style={iconColor ? { color: iconColor } : undefined}>
          {icon}
        </span>
        <span className="lbl">{label}</span>
      </div>
      <div className="num">
        {value === undefined ? (
          <Skeleton width={72} height={30} />
        ) : (
          fmtNum(value)
        )}
      </div>
      {sub && <div className="delta">{sub}</div>}
    </div>
  );
}
