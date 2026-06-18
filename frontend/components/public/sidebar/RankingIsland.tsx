/*
 * 인기 랭킹 동적 섬 (캐시 전략 — 조회수 기반은 트래픽으로 변하므로 라우트 캐시와 분리).
 *
 * 랭킹은 글 쓰기가 아니라 독자 트래픽(view_count)으로 변한다. 이 위젯을 클라이언트 섬으로 떼어내면,
 * 이를 품는 라우트(글 상세·태그 등)는 무기한 캐시 + on-demand 무효화로 둘 수 있고, 랭킹만 클라이언트에서
 * 주기적으로 갱신된다. /api/posts/ranking 을 no-store 로 가져오고 refreshSeconds(=관리자 rankingMaxAge)
 * 마다 재요청한다. SSR 시드(initial)가 있으면 첫 페인트에 바로 보여주고, 마운트 직후 최신값으로 교체한다.
 */
"use client";

import { useEffect, useState } from "react";
import type { PostSummary } from "@/lib/types";
import { RankList } from "./RankList";

interface RankingIslandProps {
  /** 표시 개수(getRanking limit). */
  limit: number;
  /** 카테고리 한정 랭킹(slug). 없으면 전체. */
  category?: string;
  /** 갱신 주기(초) — 관리자 cache_config.rankingMaxAge. 0 이하면 마운트 1회만. */
  refreshSeconds?: number;
  /** SSR 시드(있으면 첫 페인트에 표시) — 없으면 로드 전 빈 상태. */
  initial?: PostSummary[];
}

export function RankingIsland({
  limit,
  category,
  refreshSeconds = 300,
  initial = [],
}: RankingIslandProps) {
  const [posts, setPosts] = useState<PostSummary[]>(initial);

  useEffect(() => {
    let active = true;
    const load = () => {
      const qs = new URLSearchParams({ limit: String(limit) });
      if (category) qs.set("category", category);
      fetch(`/api/posts/ranking?${qs.toString()}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { content?: PostSummary[] } | null) => {
          if (active && d?.content) setPosts(d.content);
        })
        .catch(() => {
          /* 랭킹만 실패 — 기존(시드) 유지, 페이지는 영향 없음 */
        });
    };
    load();
    if (refreshSeconds > 0) {
      const id = setInterval(load, refreshSeconds * 1000);
      return () => {
        active = false;
        clearInterval(id);
      };
    }
    return () => {
      active = false;
    };
  }, [limit, category, refreshSeconds]);

  return <RankList posts={posts} />;
}
