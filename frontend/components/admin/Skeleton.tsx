/*
 * 스켈레톤 로더 (M6 — T6.15). 레퍼런스 .skel(shimmer) 패턴.
 * 너비·높이·둥근정도를 인라인으로 받는다.
 */
"use client";

import type { CSSProperties } from "react";

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  style?: CSSProperties;
}

export function Skeleton({
  width = "100%",
  height = 14,
  radius = 6,
  style,
}: SkeletonProps) {
  return (
    <span
      className="skel"
      style={{
        display: "block",
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}
