/*
 * 홈 사이드바 (screen-spec §4.1 — 고정 사이드바: 광고 박스 · 랭킹 · 인기 태그 · 하프페이지).
 *
 * 본문 블록(home_layout)과 달리 사이드바는 고정 구성이다. 공유 사이드바 위젯(Box/RankList/
 * TagCloud)·광고 슬롯(AdBox/AdHalfpage)을 재사용한다.
 * 랭킹·태그는 각각 독립 fetch — 한쪽 실패가 다른 위젯/홈을 막지 않도록 개별 폴백.
 */
import { getRanking, getTags } from "@/lib/api";
import type { PostSummary, TagWithCountDto } from "@/lib/types";
import { Box } from "@/components/public/sidebar/Box";
import { RankList } from "@/components/public/sidebar/RankList";
import { TagCloud } from "@/components/public/sidebar/TagCloud";
import { AdBox, AdHalfpage } from "@/components/public/ads/AdSlot";

export async function HomeSidebar() {
  // 위젯별 독립 폴백: 실패하면 빈 배열로 그 위젯만 생략.
  const [ranking, tags] = await Promise.all([
    getRanking({ limit: 5 }).then(
      (r) => r.content,
      () => [] as PostSummary[],
    ),
    getTags({ sort: "popular", limit: 12 }).then(
      (r) => r.content,
      () => [] as TagWithCountDto[],
    ),
  ]);

  return (
    <aside className="sidebar">
      <AdBox />

      {ranking.length > 0 && (
        <Box title="지금 가장 많이 본">
          <RankList posts={ranking} />
        </Box>
      )}

      {tags.length > 0 && (
        <Box title="인기 태그">
          <TagCloud tags={tags} />
        </Box>
      )}

      <AdHalfpage />
    </aside>
  );
}
