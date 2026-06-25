/*
 * 피드 카드 (.post — 레퍼런스 index.html LATEST FEED).
 *
 * PostSummary 1건을 [썸네일 | 본문(칩·제목·발췌·메타)] 2열로 렌더한다.
 * 칩 규칙은 PostChips(X-32), 메타는 REVIEW면 ★별점·날짜, ARTICLE이면 날짜·읽기시간.
 */
import Link from "next/link";
import type { PostSummary } from "@/lib/types";
import { CoverFallback } from "./CoverFallback";
import { PostChips } from "./Chip";
import { CardMeta } from "./CardMeta";

export function PostCard({ post }: { post: PostSummary }) {
  const href = `/posts/${post.slug}`;
  return (
    <article className="post">
      <Link href={href} aria-hidden tabIndex={-1} style={{ display: "block" }}>
        <CoverFallback
          src={post.coverImage}
          alt={post.coverImageAlt || post.title}
          ratio="4-3"
          type={post.type}
          categoryColor={post.category.color}
          focusX={post.coverFocusX}
          focusY={post.coverFocusY}
          // .post 그리드 커버 고정폭 220px(모바일 .post 116px) — thumb/body 면 충분.
          sizes="(max-width: 720px) 116px, 220px"
        />
      </Link>
      <div className="post-body">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <PostChips type={post.type} category={post.category} />
        </div>
        <h3>
          <Link href={href}>{post.title}</Link>
        </h3>
        {post.dek && (
          // 요약문도 클릭 시 상세 이동(제목 Link 보조). aria-hidden·tabIndex=-1로 중복 포커스/스크린리더 회피.
          <Link
            href={href}
            aria-hidden
            tabIndex={-1}
            className="excerpt-link"
          >
            <p className="excerpt">{post.dek}</p>
          </Link>
        )}
        <CardMeta post={post} />
      </div>
    </article>
  );
}
