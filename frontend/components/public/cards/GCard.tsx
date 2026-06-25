/*
 * 그리드 카드 (.gcard — 레퍼런스 category.html / 홈 grid 블록).
 *
 * PostSummary 1건을 세로 [16:9 썸네일 → 칩 → 제목 → 발췌 → 메타]로 렌더한다.
 */
import Link from "next/link";
import type { PostSummary } from "@/lib/types";
import { CoverFallback } from "./CoverFallback";
import { PostChips } from "./Chip";
import { CardMeta } from "./CardMeta";

export function GCard({ post }: { post: PostSummary }) {
  const href = `/posts/${post.slug}`;
  return (
    <article className="gcard">
      <Link href={href} aria-hidden tabIndex={-1} style={{ display: "block" }}>
        <CoverFallback
          src={post.coverImage}
          alt={post.coverImageAlt || post.title}
          ratio="16-9"
          type={post.type}
          categoryColor={post.category.color}
          focusX={post.coverFocusX}
          focusY={post.coverFocusY}
          // .gcard 3컬럼(~440px)→1040px 이하 2컬럼(~47vw)→720px 이하 1컬럼(100vw).
          sizes="(max-width: 720px) 100vw, (max-width: 1040px) 47vw, 440px"
        />
      </Link>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <PostChips type={post.type} category={post.category} />
      </div>
      <h3>
        <Link href={href}>{post.title}</Link>
      </h3>
      {post.dek && <p className="excerpt">{post.dek}</p>}
      <CardMeta post={post} />
    </article>
  );
}
