/*
 * 조회수 추이 선그래프 (M26, design-brief §2.3). 인라인 SVG(차트 라이브러리 금지 — M26-D10).
 * 현재 기간 선 + 이전 기간 점선 비교선(prevBuckets, 인덱스 정렬). 데이터 없는 버킷은 0-채움
 * 이라 선을 끊지 않는다(백엔드가 0 버킷 포함). 호버 시 버킷 라벨·조회수·이전 대비 툴팁.
 */
"use client";

import { useMemo, useState } from "react";
import type React from "react";
import type { Granularity } from "@/lib/admin/stats";
import { getStatsTimeseries } from "@/lib/admin/stats";
import {
  bucketAxisLabel,
  bucketTipLabel,
  fmtInt,
  niceMax,
  pct1,
  shortNum,
  sumBuckets,
} from "./util";
import { useStatsResource } from "./use-stats-resource";
import { MiniEmpty, RegionError, SkelBlock } from "./RegionStates";

const W = 1000;
const H = 320;
const PL = 54;
const PR = 18;
const PT = 20;
const PB = 34;
const IW = W - PL - PR;
const IH = H - PT - PB;
const GRID_ROWS = 4;

interface Hover {
  i: number;
  left: number;
  top: number;
}

export interface TrendChartProps {
  from: string;
  to: string;
  gran: Granularity;
}

export function TrendChart({ from, to, gran }: TrendChartProps) {
  const { data, loading, error, retry } = useStatsResource(
    () => getStatsTimeseries(from, to, gran),
    [from, to, gran],
    "추이를 불러오지 못했습니다",
  );
  const [hover, setHover] = useState<Hover | null>(null);

  const geo = useMemo(() => {
    if (!data) return null;
    const buckets = data.buckets;
    const prev = data.prevBuckets;
    const n = buckets.length;
    if (n === 0) return { empty: true as const };
    let peak = 0;
    for (const b of buckets) peak = Math.max(peak, b.views);
    for (const b of prev) peak = Math.max(peak, b.views);
    const maxV = niceMax(peak);
    const X = (i: number) => PL + (n === 1 ? IW / 2 : (IW * i) / (n - 1));
    const Y = (v: number) => PT + IH - (v / maxV) * IH;
    const line = (bs: { views: number }[]) =>
      bs.map((b, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(b.views).toFixed(1)}`).join(" ");
    const curPath = line(buckets);
    const areaPath = `${curPath} L${X(n - 1).toFixed(1)} ${Y(0)} L${X(0).toFixed(1)} ${Y(0)} Z`;
    const prevPath = prev.length ? line(prev.slice(0, n)) : "";
    const grid = Array.from({ length: GRID_ROWS + 1 }, (_, g) => {
      const v = (maxV * g) / GRID_ROWS;
      return { y: Y(v), label: shortNum(v) };
    });
    const step = Math.max(1, Math.ceil(n / 9));
    const xLabels = buckets
      .map((b, i) => ({ i, x: X(i), label: bucketAxisLabel(b.bucket, gran), show: i % step === 0 || i === n - 1 }))
      .filter((l) => l.show);
    return { empty: false as const, buckets, prev, n, maxV, X, Y, curPath, areaPath, prevPath, grid, xLabels };
  }, [data, gran]);

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    if (!geo || geo.empty) return;
    const { n, X, Y, buckets } = geo;
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - rect.left) / rect.width) * W;
    const raw = n === 1 ? 0 : Math.round((rel - PL) / (IW / (n - 1)));
    const i = Math.max(0, Math.min(n - 1, raw));
    const xPx = Math.max(64, Math.min(rect.width - 64, (X(i) / W) * rect.width));
    const yPx = (Y(buckets[i].views) / H) * rect.height;
    setHover({ i, left: xPx, top: yPx });
  }

  return (
    <div className="card">
      <div className="card-head">
        <h3>조회수 추이</h3>
        <div className="chart-legend">
          <span className="lg">
            <i className="ln" />
            현재 기간
          </span>
          <span className="lg">
            <i className="ln prev" />
            이전 기간
          </span>
        </div>
      </div>
      <div className="card-pad">
        {loading && !data ? (
          <SkelBlock height={320} />
        ) : error && !data ? (
          <RegionError message={error} onRetry={retry} />
        ) : !geo || geo.empty ? (
          <MiniEmpty title="이 기간에 데이터가 없습니다" sub="기간을 넓혀 다시 조회해 보세요." />
        ) : (
          <div className="chart-wrap">
            <svg
              className="linechart"
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              onMouseMove={onMove}
              onMouseLeave={() => setHover(null)}
            >
              {geo.grid.map((g, k) => (
                <g key={k}>
                  <line className="grid-l" x1={PL} y1={g.y.toFixed(1)} x2={W - PR} y2={g.y.toFixed(1)} />
                  <text className="ax-y" x={PL - 10} y={(g.y + 4).toFixed(1)}>
                    {g.label}
                  </text>
                </g>
              ))}
              {geo.prevPath && <path className="line-prev" d={geo.prevPath} />}
              <path className="area" d={geo.areaPath} />
              <path className="line-cur" d={geo.curPath} />
              {hover && (
                <>
                  <line
                    className="hover-x"
                    x1={geo.X(hover.i)}
                    y1={PT}
                    x2={geo.X(hover.i)}
                    y2={PT + IH}
                  />
                  <circle
                    className="pt"
                    cx={geo.X(hover.i).toFixed(1)}
                    cy={geo.Y(geo.buckets[hover.i].views).toFixed(1)}
                    r={4.5}
                  />
                </>
              )}
              {geo.xLabels.map((l) => (
                <text key={l.i} className="ax-x" x={l.x.toFixed(1)} y={H - 12}>
                  {l.label}
                </text>
              ))}
            </svg>
            {hover && (
              <TrendTip
                left={hover.left}
                top={hover.top}
                label={bucketTipLabel(geo.buckets[hover.i].bucket, gran)}
                cur={geo.buckets[hover.i].views}
                prev={geo.prev[hover.i] ? geo.prev[hover.i].views : null}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TrendTip({
  left,
  top,
  label,
  cur,
  prev,
}: {
  left: number;
  top: number;
  label: string;
  cur: number;
  prev: number | null;
}) {
  const dp = prev !== null && prev > 0 ? ((cur - prev) / prev) * 100 : null;
  let cmp: React.ReactNode;
  if (dp === null) {
    cmp = <span className="tip-cmp flat">이전 기간 비교 불가</span>;
  } else {
    const up = dp >= 0;
    cmp = (
      <span className={`tip-cmp ${up ? "up" : "down"}`}>
        {up ? "▲" : "▼"} {pct1(Math.abs(dp))}% 이전 대비
      </span>
    );
  }
  return (
    <div
      className="chart-tip"
      style={{ display: "block", left, top, transform: "translate(-50%, calc(-100% - 12px))" }}
    >
      <div className="tip-date">{label}</div>
      <div className="tip-val">
        {fmtInt(cur)}
        <span>회</span>
      </div>
      {cmp}
    </div>
  );
}
