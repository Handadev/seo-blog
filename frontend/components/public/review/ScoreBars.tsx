/*
 * 항목별 점수 막대 (screen-spec §4.4 — score-bars).
 *
 * 레퍼런스 .row = [label / track>fill / val]. 막대 길이는 score/5×100% 프론트 파생.
 * score 는 BigDecimal → string 이라 Number 변환. 파싱 실패 행은 건너뛴다.
 */
import type { ScoreBar } from "@/lib/types";

/** score/5×100 → "n%" (0~100 클램프). */
function fillWidth(score: string): string {
  const n = Number(score);
  if (Number.isNaN(n)) return "0%";
  const pct = Math.max(0, Math.min(100, (n / 5) * 100));
  return `${pct}%`;
}

/** 표시용 점수 — 정수면 .0 제거, 그 외 한 자리. */
function valLabel(score: string): string {
  const n = Number(score);
  if (Number.isNaN(n)) return score;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function ScoreBars({ bars }: { bars: ScoreBar[] }) {
  if (bars.length === 0) return null;
  return (
    <div className="score-bars">
      {bars.map((bar, i) => (
        <div className="row" key={i}>
          <span className="label">{bar.label}</span>
          <div className="track">
            <div className="fill" style={{ width: fillWidth(bar.score) }} />
          </div>
          <span className="val">{valLabel(bar.score)}</span>
        </div>
      ))}
    </div>
  );
}
