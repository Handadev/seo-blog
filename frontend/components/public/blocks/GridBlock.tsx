/*
 * Grid 블록 (screen-spec §4.1 — 카드 그리드, 레퍼런스 .grid + .gcard).
 *
 * getPosts(sort·category·postType) 결과를 GCard 그리드로 렌더. cols(2/3/4)는 globals.css
 * 기본 3열을 인라인 grid-template-columns 로 덮어쓴다(모바일은 globals.css 미디어쿼리가 축소).
 */
import type { CSSProperties } from "react";
import { getPosts } from "@/lib/api";
import { GCard } from "@/components/public/cards/GCard";
import { SectionHead } from "@/components/public/cards/SectionHead";
import { EmptyState } from "./EmptyState";
import { type GridOpts, type GridCols, toApiSort, toApiType } from "./opts";

/** cols 가 기본(3)이 아닐 때만 grid-template-columns 를 덮어쓴다. */
function gridStyle(cols: GridCols): CSSProperties | undefined {
  return cols === 3
    ? undefined
    : { gridTemplateColumns: `repeat(${cols}, 1fr)` };
}

export async function GridBlock({ opts }: { opts: GridOpts }) {
  const res = await getPosts({
    sort: toApiSort(opts.sort),
    category: opts.category,
    type: toApiType(opts.postType),
    size: opts.count,
  });
  const posts = res.content;
  const moreHref = opts.category ? `/category/${opts.category}` : undefined;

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
