/*
 * 리뷰 평가 블록 묶음 (screen-spec §4.4 — 커버 figure 직후, prose 본문 앞).
 *
 * 레퍼런스 review.html 순서: verdict → quick-specs → score-bars → pros-cons.
 * (상세 스펙표 SpecTable 은 본문 뒤에 별도로 배치 → 페이지가 직접 렌더.)
 * 각 하위 블록은 데이터 누락 시 스스로 null 을 반환해 블록 단위로 생략된다(§4.4).
 */
import type { ReviewDetailDto } from "@/lib/types";
import { Verdict } from "./Verdict";
import { QuickSpecs } from "./QuickSpecs";
import { ScoreBars } from "./ScoreBars";
import { ProsCons } from "./ProsCons";

export function ReviewBlock({ review }: { review: ReviewDetailDto }) {
  return (
    <>
      <Verdict review={review} />
      <QuickSpecs items={review.quickSpecs} />
      <ScoreBars bars={review.scoreBars} />
      <ProsCons pros={review.pros} cons={review.cons} />
    </>
  );
}
