/*
 * 홈 사이드바 (screen-spec §4.1 — 고정 사이드바: 랭킹 · 인기 태그).
 *
 * 본문 블록(home_layout)과 달리 사이드바는 고정 구성이다. 공유 사이드바 위젯(Box/RankList/
 * TagCloud)을 재사용한다. (M20.1: 광고 박스/하프페이지 더미는 미노출 정책에 따라 제거.)
 * 랭킹·태그는 각각 독립 fetch — 한쪽 실패가 다른 위젯/홈을 막지 않도록 개별 폴백.
 */
import { getTags } from "@/lib/api";
import { rankingRefreshSeconds } from "@/lib/cache-config";
import type { TagWithCountDto } from "@/lib/types";
import { Box } from "@/components/public/sidebar/Box";
import { RankingIsland } from "@/components/public/sidebar/RankingIsland";
import { TagCloud } from "@/components/public/sidebar/TagCloud";

export async function HomeSidebar() {
  // 랭킹은 조회수 기반(트래픽 구동)이라 클라이언트 섬으로 분리 — 라우트 캐시와 무관하게 주기 갱신.
  // 인기 태그는 글 수(쓰기 구동)라 서버 렌더 유지(목록 무효화에 묶임). 실패 시 그 위젯만 생략.
  const [refresh, tags] = await Promise.all([
    rankingRefreshSeconds(),
    getTags({ sort: "popular", limit: 12 }).then(
      (r) => r.content,
      () => [] as TagWithCountDto[],
    ),
  ]);

  return (
    <aside className="sidebar">
      <Box title="지금 가장 많이 본">
        <RankingIsland limit={5} refreshSeconds={refresh} />
      </Box>

      {tags.length > 0 && (
        <Box title="인기 태그">
          <TagCloud tags={tags} />
        </Box>
      )}
    </aside>
  );
}
