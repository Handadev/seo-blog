/*
 * 인기 랭킹 리스트 (.rank-list — 레퍼런스 "지금 가장 많이 본").
 *
 * PostSummary[] 를 순위 번호 + mini 카드(제목 + 카테고리칩)로 렌더한다.
 * 데이터: GET /api/posts/ranking (getRanking → ContentResponse<PostSummary>).
 * Box 래퍼는 호출측(사이드바)에서 감싼다 — 다른 자리(홈 ranking 블록)에서도 재사용 가능.
 */
import Link from "next/link";
import type { PostSummary } from "@/lib/types";
import { CategoryChip, ReviewChip } from "@/components/public/cards/Chip";

export function RankList({ posts }: { posts: PostSummary[] }) {
  if (posts.length === 0) return null;
  return (
    <div className="rank-list">
      {posts.map((post, i) => (
        <div className="mini" key={post.id}>
          <span className="rank-num">{i + 1}</span>
          <div>
            {/* h3 — Box 제목(h2) 하위. h2→h3 로 heading-order 레벨 스킵 회피. */}
            <h3>
              <Link href={`/posts/${post.slug}`}>{post.title}</Link>
            </h3>
            <div className="card-meta">
              {post.type === "REVIEW" ? (
                <ReviewChip dot={false} />
              ) : (
                <CategoryChip category={post.category} dot={false} />
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
