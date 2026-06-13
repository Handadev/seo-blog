/*
 * Ranking 블록 (screen-spec §4.1 — 조회수 TOP, 본문 영역 버전).
 *
 * getRanking(limit 1~12) → 공유 RankList(.rank-list) 로 순위 목록을 렌더한다.
 * 사이드바의 랭킹 위젯과 같은 컴포넌트를 재사용하되, 본문 블록이라 SectionHead 를 얹는다.
 * 랭킹만 실패해도 홈 전체가 죽지 않도록 호출측(page)에서 폴백을 잡는다.
 */
import { getRanking } from "@/lib/api";
import { RankList } from "@/components/public/sidebar/RankList";
import { SectionHead } from "@/components/public/cards/SectionHead";
import { EmptyState } from "./EmptyState";
import type { RankingOpts } from "./opts";

export async function RankingBlock({ opts }: { opts: RankingOpts }) {
  const res = await getRanking({ limit: opts.count });
  const posts = res.content;

  return (
    <section>
      {opts.title && <SectionHead title={opts.title} />}
      {posts.length === 0 ? <EmptyState /> : <RankList posts={posts} />}
    </section>
  );
}
