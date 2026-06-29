/*
 * 공개 영역 공유 컴포넌트 배럴 (home/list/detail 워커 공용 계약).
 *
 * 페이지 워커는 여기서 카드/칩/사이드바/광고/섹션 컴포넌트를 가져온다.
 * 모든 prop 타입은 PostSummary / CategoryDto / TagWithCountDto 기반.
 */

// 공유 카드
export { PostCard } from "./cards/PostCard";
export { GCard } from "./cards/GCard";
export { SectionHead } from "./cards/SectionHead";
export { CardMeta } from "./cards/CardMeta";
export { CoverFallback, type CoverRatio } from "./cards/CoverFallback";
// 칩(X-32): PostChips = type 기반 조합(REVIEW=[리뷰칩]+[카테고리칩], ARTICLE=[카테고리칩]).
export { CategoryChip, ReviewChip, PostChips } from "./cards/Chip";
export {
  relativeTime,
  formatDate,
  readingTime,
  ratingLabel,
} from "./cards/format";

// 사이드바 위젯
export { Box } from "./sidebar/Box";
export { RankList } from "./sidebar/RankList";
export { TagCloud } from "./sidebar/TagCloud";

// 조회수 동적 섬(클라이언트) — 글 상세 바이라인(M5).
export { ViewCount } from "./ViewCount";

// 댓글 섹션(클라이언트) — Remark42 셀프호스트 임베드, 자체 DB·DB서버 불필요(BoltDB 파일).
export { CommentsSection } from "./CommentsSection";

// 광고 슬롯
export {
  AdLeaderboard,
  AdSkyscraper,
  AdInline,
  AdBox,
  AdHalfpage,
  AdStickyFoot,
  TaboolaWidget,
} from "./ads/AdSlot";
