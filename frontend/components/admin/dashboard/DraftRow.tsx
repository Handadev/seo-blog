/*
 * 임시저장 리스트 행 (M6 — T6.18). 레퍼런스 대시보드 우측 카드의 draft 항목.
 * 썸네일(커버 폴백 — 카테고리 톤) + 제목 + "n시간 전 수정 · 카테고리".
 */
"use client";

import Link from "next/link";
import { IconFileText } from "@/components/admin";
import type { AdminPostSummary } from "@/lib/admin";
import { fmtRelative, thumbTone } from "./format";

export function DraftRow({ post }: { post: AdminPostSummary }) {
  const tone = thumbTone(post.category.slug);
  return (
    <Link
      className="flex items-center gap-12"
      href={`/admin/posts/${post.id}/edit`}
      style={{ padding: 10, borderRadius: 9, background: "var(--surface-2)" }}
    >
      <span className={`row-thumb${tone ? ` ${tone}` : ""}`}>
        {post.coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.coverImage}
            alt=""
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <IconFileText />
        )}
      </span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span
          style={{
            display: "block",
            fontWeight: 600,
            fontSize: 13.5,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {post.title || "(제목 없음)"}
        </span>
        <span className="faint" style={{ fontSize: 12 }}>
          {fmtRelative(post.updatedAt)} 수정 · {post.category.name}
        </span>
      </span>
    </Link>
  );
}
