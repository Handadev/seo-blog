/*
 * 글별 조회수 테이블 (M26, design-brief §2.5). 데스크톱=표 / 모바일=카드 리스트.
 * 유입 성격은 sources(5종 0-채움) 가로 100% 스택 바(호버 시 내역). 행 클릭 → 상세 드로어.
 *
 * 정렬: 백엔드 sort 화이트리스트(views DESC / title ASC / recent DESC — 방향 고정)를 그대로 따른다.
 * 헤더 클릭은 정렬 '키'를 바꾼다(백엔드가 방향을 결정하므로 클라이언트 오름/내림 토글 없음).
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import type React from "react";
import type { PostSort, PostStatItem, SourceMap } from "@/lib/admin/stats";
import { getStatsPosts } from "@/lib/admin/stats";
import { Pagination } from "@/components/admin/Pagination";
import { EmptyState } from "@/components/admin/EmptyState";
import { IconFileText } from "@/components/admin/icons";
import { SOURCE_META, fmtInt, pct1, srcColor, srcLabel } from "./util";
import { useStatsResource } from "./use-stats-resource";
import { RegionError, SkelBlock } from "./RegionStates";

const PAGE_SIZE = 20;

interface SegTip {
  label: string;
  color: string;
  pct: number;
  x: number;
  y: number;
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width:640px)");
    const apply = () => setMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return mobile;
}

function sourcesTotal(sources: SourceMap): number {
  return SOURCE_META.reduce((a, s) => a + (sources[s.key] ?? 0), 0);
}

function StackBar({
  sources,
  size,
  onSegMove,
  onSegLeave,
}: {
  sources: SourceMap;
  size?: "sm" | "lg";
  onSegMove: (e: React.MouseEvent, label: string, color: string, pct: number) => void;
  onSegLeave: () => void;
}) {
  const total = sourcesTotal(sources) || 1;
  return (
    <div className={`stack${size ? ` ${size}` : ""}`}>
      {SOURCE_META.map((s) => {
        const v = sources[s.key] ?? 0;
        if (!v) return null;
        const pct = (v / total) * 100;
        return (
          <i
            key={s.key}
            style={{ width: `${pct.toFixed(2)}%`, background: srcColor(s.key) }}
            onMouseMove={(e) => onSegMove(e, srcLabel(s.key), srcColor(s.key), pct)}
            onMouseLeave={onSegLeave}
          />
        );
      })}
    </div>
  );
}

function SortHeader({
  label,
  col,
  active,
  dir,
  onSort,
  className,
}: {
  label: string;
  col: PostSort;
  active: boolean;
  dir: "asc" | "desc";
  onSort: (col: PostSort) => void;
  className?: string;
}) {
  return (
    <th className={`sortable${className ? ` ${className}` : ""}`} onClick={() => onSort(col)}>
      {label} <span className={`arr${active ? " on" : ""}`}>{dir === "asc" ? "▴" : "▾"}</span>
    </th>
  );
}

export interface PostsTableProps {
  from: string;
  to: string;
  page: number;
  sort: PostSort;
  onPageChange: (page: number) => void;
  onSort: (col: PostSort) => void;
  onOpenPost: (postId: number) => void;
}

export function PostsTable({
  from,
  to,
  page,
  sort,
  onPageChange,
  onSort,
  onOpenPost,
}: PostsTableProps) {
  const { data, loading, error, retry } = useStatsResource(
    () => getStatsPosts(from, to, page, PAGE_SIZE, sort),
    [from, to, page, sort],
    "글 목록을 불러오지 못했습니다",
  );
  const mobile = useIsMobile();
  const [tip, setTip] = useState<SegTip | null>(null);

  const onSegMove = (e: React.MouseEvent, label: string, color: string, pct: number) =>
    setTip({ label, color, pct, x: e.clientX, y: e.clientY });
  const onSegLeave = () => setTip(null);

  const totalPages = useMemo(
    () => (data ? Math.ceil(data.total / PAGE_SIZE) : 0),
    [data],
  );

  if (loading && !data) {
    return (
      <div className="card">
        <div className="card-pad">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkelBlock key={i} height={44} />
          ))}
        </div>
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="card">
        <div className="card-pad">
          <RegionError message={error} onRetry={retry} />
        </div>
      </div>
    );
  }
  if (!data) return null;

  if (data.total === 0 || data.items.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={<IconFileText />}
          title="이 기간에 조회된 글이 없습니다"
          description="기간을 넓혀 다시 조회하거나, 글을 발행하면 이곳에서 조회수를 확인할 수 있습니다."
          action={
            <a className="btn primary" href="/admin/posts/new">
              새 글 작성
            </a>
          }
        />
      </div>
    );
  }

  const startRank = page * PAGE_SIZE;

  return (
    <>
      {mobile ? (
        <div className="card">
          <div className="post-cards">
            {data.items.map((p, i) => (
              <PostCard
                key={p.postId}
                post={p}
                rank={startRank + i + 1}
                onOpen={onOpenPost}
                onSegMove={onSegMove}
                onSegLeave={onSegLeave}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="tbl stats-tbl">
              <thead>
                <tr>
                  <th className="rank-col">순위</th>
                  <SortHeader
                    label="제목"
                    col="title"
                    active={sort === "title"}
                    dir="asc"
                    onSort={onSort}
                  />
                  <SortHeader
                    label="조회수"
                    col="views"
                    active={sort === "views"}
                    dir="desc"
                    onSort={onSort}
                    className="num-col"
                  />
                  <th className="num-col share-col">비중</th>
                  <th className="src-col">유입 성격</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((p, i) => (
                  <tr key={p.postId} onClick={() => onOpenPost(p.postId)}>
                    <td className="rank-col tnum">{startRank + i + 1}</td>
                    <td className="title-cell">
                      {p.title}
                      {p.categoryName && (
                        <div className="sub">
                          <span className="chip">{p.categoryName}</span>
                        </div>
                      )}
                    </td>
                    <td className="num-col tnum">{fmtInt(p.views)}</td>
                    <td className="num-col tnum share-col faint">{pct1(p.share)}%</td>
                    <td className="src-col">
                      <StackBar sources={p.sources} onSegMove={onSegMove} onSegLeave={onSegLeave} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
      )}

      {tip && (
        <div
          className="stack-tip"
          style={{ display: "flex", left: tip.x + 12, top: tip.y - 34 }}
        >
          <span className="st-dot" style={{ background: tip.color }} />
          {tip.label} <b>{pct1(tip.pct)}%</b>
        </div>
      )}
    </>
  );
}

function PostCard({
  post,
  rank,
  onOpen,
  onSegMove,
  onSegLeave,
}: {
  post: PostStatItem;
  rank: number;
  onOpen: (postId: number) => void;
  onSegMove: (e: React.MouseEvent, label: string, color: string, pct: number) => void;
  onSegLeave: () => void;
}) {
  return (
    <div className="pcard" onClick={() => onOpen(post.postId)}>
      <div className="pc-top">
        <span className="rank-num tnum">{rank}</span>
        <span className="pc-title">{post.title}</span>
      </div>
      <div className="pc-meta">
        {post.categoryName && <span className="chip">{post.categoryName}</span>}
        <span className="pc-v tnum">{fmtInt(post.views)}회</span>
        <span className="pc-s tnum faint">{pct1(post.share)}%</span>
      </div>
      <StackBar sources={post.sources} size="sm" onSegMove={onSegMove} onSegLeave={onSegLeave} />
    </div>
  );
}
