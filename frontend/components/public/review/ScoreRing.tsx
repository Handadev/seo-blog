/*
 * 총점 원형 게이지 (screen-spec §4.4 — score-ring, 레퍼런스 review.html + app.js).
 *
 * globals.css .score-ring 이 conic-gradient(... calc(var(--val)/5*100%) ...) 로 호(arc)를
 * 그린다. 레퍼런스는 app.js 가 data-score → --val 을 주입했지만, 여기선 SSR 인라인 변수로
 * 직접 설정한다(클라이언트 JS 불필요). overall_score(BigDecimal → string) 를 Number 파생.
 */
import type { CSSProperties } from "react";

type RingStyle = CSSProperties & { "--val"?: number };

/** 4.5/5 형태 표기. 정수면 .0 없이, 그 외 한 자리. */
function ringNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function ScoreRing({ score }: { score: string | number }) {
  const n = typeof score === "number" ? score : Number(score);
  if (Number.isNaN(n)) return null;
  const style: RingStyle = { "--val": n };
  return (
    <div className="score-ring" style={style}>
      <div className="num">
        {ringNumber(n)}
        <small>/5</small>
      </div>
    </div>
  );
}
