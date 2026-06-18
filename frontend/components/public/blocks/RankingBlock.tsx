/*
 * Ranking 블록 (screen-spec §4.1 — 조회수 TOP, 본문 영역 버전).
 *
 * getRanking(limit 1~12) → 공유 RankList(.rank-list) 로 순위 목록을 렌더한다.
 * 사이드바의 랭킹 위젯과 같은 컴포넌트를 재사용하되, 본문 블록이라 SectionHead 를 얹는다.
 * 랭킹만 실패해도 홈 전체가 죽지 않도록 호출측(page)에서 폴백을 잡는다.
 */
import { rankingRefreshSeconds } from "@/lib/cache-config";
import { RankingIsland } from "@/components/public/sidebar/RankingIsland";
import { SectionHead } from "@/components/public/cards/SectionHead";
import type { RankingOpts } from "./opts";

export async function RankingBlock({ opts }: { opts: RankingOpts }) {
  // 조회수 기반 랭킹 — 클라이언트 섬으로 분리(라우트 캐시와 무관하게 주기 갱신). 빈 결과는 RankList 가 null.
  const refresh = await rankingRefreshSeconds();

  return (
    <section>
      {opts.title && <SectionHead title={opts.title} />}
      <RankingIsland limit={opts.count} refreshSeconds={refresh} />
    </section>
  );
}
