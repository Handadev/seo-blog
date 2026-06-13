/*
 * 상태/타입/역할 배지 (M6 — T6.15). 레퍼런스 .badge 변형 매핑.
 * 도메인 enum 을 받아 한글 라벨 + 색을 결정하는 프리셋 + 일반 Badge.
 */
"use client";

import type { ReactNode } from "react";
import type {
  AdminPostStatus,
  AdminRole,
  PostType,
} from "@/lib/admin";

/** 일반 배지 — variant 는 admin.css 의 .badge.* 클래스명. */
export function Badge({
  variant,
  children,
}: {
  variant?: string;
  children: ReactNode;
}) {
  return <span className={`badge${variant ? ` ${variant}` : ""}`}>{children}</span>;
}

const STATUS_LABEL: Record<AdminPostStatus, string> = {
  PUBLISHED: "발행",
  DRAFT: "초안",
  SCHEDULED: "예약",
};
const STATUS_VARIANT: Record<AdminPostStatus, string> = {
  PUBLISHED: "published",
  DRAFT: "draft",
  SCHEDULED: "scheduled",
};

/** 글 상태 배지. */
export function StatusBadge({ status }: { status: AdminPostStatus }) {
  return (
    <span className={`badge ${STATUS_VARIANT[status]}`}>
      <span className="dot" />
      {STATUS_LABEL[status]}
    </span>
  );
}

/** 글 타입 배지(ARTICLE/REVIEW). */
export function TypeBadge({ type }: { type: PostType }) {
  return type === "REVIEW" ? (
    <span className="badge type-review">리뷰</span>
  ) : (
    <span className="badge type-article">아티클</span>
  );
}

/** 역할 배지(SUPER_ADMIN/EDITOR). */
export function RoleBadge({ role }: { role: AdminRole }) {
  return role === "SUPER_ADMIN" ? (
    <span className="badge role-super">최고 관리자</span>
  ) : (
    <span className="badge role-editor">편집자</span>
  );
}
