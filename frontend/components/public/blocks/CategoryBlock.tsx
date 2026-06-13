/*
 * Category 블록 (screen-spec §4.1 — 특정 카테고리 묶음).
 *
 * 한 카테고리의 최신 글을 GCard 그리드로 묶어 보여준다(grid 블록의 카테고리 고정 변형).
 * 섹션 헤더의 "전체 보기 →" 는 해당 카테고리 페이지로 연결. category 미지정 시 렌더 생략.
 */
import type { CSSProperties } from "react";
import { getPosts } from "@/lib/api";
import { GCard } from "@/components/public/cards/GCard";
import { SectionHead } from "@/components/public/cards/SectionHead";
import { EmptyState } from "./EmptyState";
import type { CategoryOpts, GridCols } from "./opts";

function gridStyle(cols: GridCols): CSSProperties | undefined {
  return cols === 3
    ? undefined
    : { gridTemplateColumns: `repeat(${cols}, 1fr)` };
}

export async function CategoryBlock({ opts }: { opts: CategoryOpts }) {
  if (!opts.category) return null;

  const res = await getPosts({
    category: opts.category,
    sort: "latest",
    size: opts.count,
  });
  const posts = res.content;
  const moreHref = `/category/${opts.category}`;

  return (
    <section>
      {opts.title && <SectionHead title={opts.title} moreHref={moreHref} />}
      {posts.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid" style={gridStyle(opts.cols)}>
          {posts.map((post) => (
            <GCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </section>
  );
}
