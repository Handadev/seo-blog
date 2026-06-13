/*
 * 리뷰 상세 블록 배럴 (T3.9). 글 상세(detail) 레인 전용.
 *
 * ReviewBlock = 커버 직후 평가 블록 묶음(verdict·quick-specs·score-bars·pros-cons).
 * SpecTable 은 본문 뒤 별도 배치라 따로 export. 개별 컴포넌트도 노출(테스트·재배치 대비).
 */
export { ReviewBlock } from "./ReviewBlock";
export { SpecTable } from "./SpecTable";
export { ScoreRing } from "./ScoreRing";
export { Verdict } from "./Verdict";
export { QuickSpecs } from "./QuickSpecs";
export { ScoreBars } from "./ScoreBars";
export { ProsCons } from "./ProsCons";
export { Stars, starString } from "./Stars";
