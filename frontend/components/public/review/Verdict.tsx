/*
 * 총평 블록 (screen-spec §4.4 — verdict: score-ring + 제목·요약·별).
 *
 * 레퍼런스 review.html .verdict = [score-ring][verdict-body(h3·p·verdict-stars)].
 * verdict_title/summary 가 비면 블록 단위 생략(상위에서 판단).
 */
import type { ReviewDetailDto } from "@/lib/types";
import { ScoreRing } from "./ScoreRing";
import { Stars } from "./Stars";

export function Verdict({ review }: { review: ReviewDetailDto }) {
  const { overallScore, verdictTitle, verdictSummary } = review;
  // 총평 텍스트가 전혀 없으면 블록 생략(누락 필드 = 블록 단위 생략, §4.4).
  if (!verdictTitle && !verdictSummary) return null;
  return (
    <div className="verdict">
      <ScoreRing score={overallScore} />
      <div className="verdict-body">
        {verdictTitle && <h3>{verdictTitle}</h3>}
        {verdictSummary && <p>{verdictSummary}</p>}
        <Stars score={overallScore} />
      </div>
    </div>
  );
}
