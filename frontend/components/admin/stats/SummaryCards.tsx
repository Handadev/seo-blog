/*
 * 요약 카드 4장 (M26, design-brief §2.2). 기존 대시보드 StatCard(.stat-grid/.stat) 재사용.
 * summary 는 페이지가 조회해 내려준다(statsSince 를 컨트롤바 ⓘ·배너와 공유하기 위함).
 */
"use client";

import type { ReactNode } from "react";
import type { StatsSummary } from "@/lib/admin/stats";
import { fmtInt, pct1 } from "./util";
import { InfoPopover } from "./InfoPopover";
import { RegionError, SkelBlock } from "./RegionStates";

interface CardIcon {
  paths: ReactNode;
}

const ICONS: Record<"views" | "avg" | "search" | "total", CardIcon> = {
  views: { paths: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></> },
  avg: { paths: <><path d="M3 3v18h18" /><path d="M7 14l3-3 3 3 4-5" /></> },
  search: { paths: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></> },
  total: { paths: <><path d="M12 8v4l3 2" /><circle cx="12" cy="12" r="9" /></> },
};

function DeltaBadge({ deltaPct }: { deltaPct: number | null }) {
  if (deltaPct === null) {
    return <span className="delta-badge flat">이전 기간 데이터 없음</span>;
  }
  const up = deltaPct > 0.05;
  const down = deltaPct < -0.05;
  const cls = up ? "up" : down ? "down" : "flat";
  const arrow = up ? "▲" : down ? "▼" : "＝";
  return (
    <span className={`delta-badge ${cls}`}>
      {arrow} {pct1(Math.abs(deltaPct))}%<span className="dcmp">이전 기간 대비</span>
    </span>
  );
}

function Card({
  icon,
  label,
  info,
  num,
  sub,
}: {
  icon: ReactNode;
  label: string;
  info?: ReactNode;
  num: string;
  sub: ReactNode;
}) {
  return (
    <div className="stat">
      <div className="top">
        <span className="ico">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            {icon}
          </svg>
        </span>
        <span className="lbl">
          {label}
          {info}
        </span>
      </div>
      <div className="num">{num}</div>
      <div className="delta-wrap">{sub}</div>
    </div>
  );
}

export interface SummaryCardsProps {
  summary: StatsSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function SummaryCards({ summary, loading, error, onRetry }: SummaryCardsProps) {
  if (loading && !summary) {
    return (
      <div className="stat-grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkelBlock key={i} height={118} />
        ))}
      </div>
    );
  }
  if (error && !summary) {
    return (
      <div className="card">
        <div className="card-pad">
          <RegionError message={error} onRetry={onRetry} />
        </div>
      </div>
    );
  }
  if (!summary) return null;

  const totalInfo = (
    <InfoPopover align="right" label="총 누적 조회수 안내">
      블로그 개설 이후 전체 누적 조회수입니다.
      {summary.statsSince && (
        <>
          <br />
          일별 통계 집계 시작(<b>{summary.statsSince}</b>) 이전 조회수까지 포함하므로{" "}
        </>
      )}
      {!summary.statsSince && " "}
      <b>기간 합계와 일치하지 않습니다.</b>
    </InfoPopover>
  );

  return (
    <div className="stat-grid">
      <Card
        icon={ICONS.views.paths}
        label="기간 조회수"
        num={fmtInt(summary.views)}
        sub={<DeltaBadge deltaPct={summary.deltaPct} />}
      />
      <Card
        icon={ICONS.avg.paths}
        label="일평균"
        num={fmtInt(summary.dailyAvg)}
        sub={<span className="delta">하루 기준</span>}
      />
      <Card
        icon={ICONS.search.paths}
        label="검색 유입"
        num={`${pct1(summary.searchShare)}%`}
        sub={<span className="delta">전체 조회 중 검색 비중</span>}
      />
      <Card
        icon={ICONS.total.paths}
        label="총 누적 조회수"
        info={totalInfo}
        num={fmtInt(summary.totalViewsAllTime)}
        sub={<span className="delta">블로그 개설 이후 전체</span>}
      />
    </div>
  );
}
