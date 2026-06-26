/*
 * 글 목록 테이블 행 (M6 — T6.19). 레퍼런스 admin/posts.html <tr>.
 * 체크박스 · 썸네일(커버 폴백) · 제목(+SINGLE 레이아웃 배지) · 타입 · 카테고리 칩 ·
 * 상태 배지 · 조회수 · 발행일 · 행 메뉴(편집/미리보기/복제/삭제).
 */
"use client";

import Link from "next/link";
import {
  RowMenu,
  StatusBadge,
  TypeBadge,
  useToast,
  IconEdit,
  IconEye,
  IconTrash,
} from "@/components/admin";
import { IconCopy, IconImage } from "@/components/admin/dashboard/icons";
import { postsApi } from "@/lib/admin";
import type { AdminPostSummary } from "@/lib/admin";
import { fmtDateTime, fmtNum, thumbTone } from "@/components/admin/dashboard/format";

export interface PostRowProps {
  post: AdminPostSummary;
  checked: boolean;
  onToggle: (id: number) => void;
  onDuplicate: (post: AdminPostSummary) => void;
  onDelete: (post: AdminPostSummary) => void;
}

export function PostRow({
  post,
  checked,
  onToggle,
  onDuplicate,
  onDelete,
}: PostRowProps) {
  const { toast } = useToast();
  const tone = thumbTone(post.category.slug);
  const dateText =
    post.status === "SCHEDULED"
      ? `${fmtDateTime(post.publishedAt)} 예약`
      : fmtDateTime(post.publishedAt);

  // 미리보기: 공개 라우트는 PUBLISHED 만 서빙(비발행은 404). 따라서
  //  - PUBLISHED → 공개 /posts/{slug} 새 탭
  //  - DRAFT/SCHEDULED → previewToken 발급 후 /preview/{token}(에디터 미리보기와 동일 흐름)
  const openPreview = async () => {
    if (post.status === "PUBLISHED") {
      window.open(
        `/posts/${encodeURIComponent(post.slug)}`,
        "_blank",
        "noopener",
      );
      return;
    }
    try {
      const { token } = await postsApi.previewToken(post.id);
      window.open(`${window.location.origin}/preview/${token}`, "_blank", "noopener");
    } catch {
      toast("미리보기 토큰 발급에 실패했습니다", "err");
    }
  };

  return (
    <tr>
      <td>
        <span
          className={`cbx${checked ? " on" : ""}`}
          role="checkbox"
          aria-checked={checked}
          tabIndex={0}
          aria-label="행 선택"
          onClick={() => onToggle(post.id)}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              onToggle(post.id);
            }
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
            <path d="M5 13l4 4L19 7" />
          </svg>
        </span>
      </td>
      <td>
        <span className={`row-thumb${tone ? ` ${tone}` : ""}`}>
          {post.coverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.coverImage}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <IconImage />
          )}
        </span>
      </td>
      <td className="title-cell">
        <Link href={`/admin/posts/${post.id}/edit`}>{post.title}</Link>
        {post.layout === "SINGLE" && (
          <>
            {" "}
            <span className="badge layout">싱글</span>
          </>
        )}
      </td>
      <td>
        <TypeBadge type={post.type} />
      </td>
      <td>
        <span className={`chip${tone ? ` ${tone}` : ""}`}>
          <span className="dot" />
          {post.category.name}
        </span>
      </td>
      <td>
        <StatusBadge status={post.status} />
      </td>
      <td className="num-col tnum">
        {post.status === "PUBLISHED" ? fmtNum(post.viewCount) : "—"}
      </td>
      <td className="faint">{dateText}</td>
      <td className="faint">{fmtDateTime(post.updatedAt)}</td>
      <td>
        <RowMenu
          ariaLabel={`${post.title} 작업`}
          items={[
            {
              label: "편집",
              icon: <IconEdit />,
              onSelect: () => {
                window.location.href = `/admin/posts/${post.id}/edit`;
              },
            },
            {
              label: "미리보기",
              icon: <IconEye />,
              onSelect: () => {
                void openPreview();
              },
            },
            {
              label: "복제",
              icon: <IconCopy />,
              onSelect: () => onDuplicate(post),
            },
            {
              label: "삭제",
              icon: <IconTrash />,
              danger: true,
              separated: true,
              onSelect: () => onDelete(post),
            },
          ]}
        />
      </td>
    </tr>
  );
}
