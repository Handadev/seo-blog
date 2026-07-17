/*
 * 유입 사이트(가로 막대) + 유입 성격(도넛) (M26, design-brief §2.4). 한 번의 referrers
 * 조회를 두 카드가 공유한다. `내부 이동 포함` 토글은 페이지 상태(includeInternal)라 두 카드가
 * 연동된다 — 켜면 INTERNAL 이 sources/hosts 에 추가된다(끄면 키 자체가 없음, 0 아님).
 *
 * sources 는 응답에 있는 키만 렌더(5칸 고정 슬롯 가정 금지 — design-brief §1.5 경고).
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { getStatsReferrers } from "@/lib/admin/stats";
import { IconCheck } from "@/components/admin/icons";
import {
  fmtInt,
  hostLabel,
  isBracketHost,
  pct1,
  presentSources,
  srcColor,
  srcLabel,
} from "./util";
import { InfoPopover } from "./InfoPopover";
import { useStatsResource } from "./use-stats-resource";
import { MiniEmpty, RegionError, SkelBlock } from "./RegionStates";

const TOP_N = 10;
const DONUT_R = 52;
const DONUT_C = 2 * Math.PI * DONUT_R;

export interface InfluxProps {
  from: string;
  to: string;
  includeInternal: boolean;
  onToggleInternal: () => void;
}

function InternalToggle({
  checked,
  onToggle,
}: {
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="incl-toggle">
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        style={{ position: "absolute", opacity: 0, width: 0, height: 0 }}
      />
      <span className={`cbx${checked ? " on" : ""}`}>
        <IconCheck />
      </span>
      내부 이동 포함
    </label>
  );
}

export function Influx({ from, to, includeInternal, onToggleInternal }: InfluxProps) {
  const { data, loading, error, retry } = useStatsResource(
    () => getStatsReferrers(from, to, includeInternal),
    [from, to, includeInternal],
    "유입 데이터를 불러오지 못했습니다",
  );
  const [expanded, setExpanded] = useState(false);

  // 기간·토글이 바뀌면 '더 보기' 접힘으로 초기화.
  useEffect(() => {
    setExpanded(false);
  }, [from, to, includeInternal]);

  const donut = useMemo(() => {
    if (!data) return null;
    const keys = presentSources(data.sources);
    const total = keys.reduce((a, k) => a + (data.sources[k] ?? 0), 0);
    let offset = 0;
    const segs = keys.map((k) => {
      const v = data.sources[k] ?? 0;
      const len = total ? (v / total) * DONUT_C : 0;
      const seg = { k, len, offset, v, pct: total ? (v / total) * 100 : 0 };
      offset += len;
      return seg;
    });
    return { keys, total, segs };
  }, [data]);

  const hostsTotal = donut?.total ?? 0;
  const hosts = data?.hosts ?? [];
  const shownHosts = expanded ? hosts : hosts.slice(0, TOP_N);
  const maxHost = hosts[0]?.views ?? 1;

  const hostsBody = () => {
    if (loading && !data) return <SkelBlock height={360} />;
    if (error && !data) return <RegionError message={error} onRetry={retry} />;
    if (hostsTotal === 0 || hosts.length === 0) {
      return <MiniEmpty title="이 기간에 데이터가 없습니다" sub="기간을 넓혀 다시 조회해 보세요." />;
    }
    return (
      <>
        <div className="host-list">
          {shownHosts.map((h, idx) => {
            const bracket = isBracketHost(h.host);
            return (
              <div className="host-row" key={`${h.host}-${h.source}-${idx}`}>
                <div className={`host-name${bracket ? " bracket" : ""}`}>
                  {bracket ? hostLabel(h.host) : h.host}
                  {h.host === "(other)" && (
                    <InfoPopover label="기타 유입처 안내">
                      하루 고유 유입처 상한(500개)을 넘어 하나로 묶인 나머지입니다.
                    </InfoPopover>
                  )}
                </div>
                <span className="src-badge" style={{ "--c": srcColor(h.source) } as React.CSSProperties}>
                  {srcLabel(h.source)}
                </span>
                <div className="host-bar">
                  <i
                    style={{
                      width: `${((h.views / maxHost) * 100).toFixed(1)}%`,
                      background: srcColor(h.source),
                    }}
                  />
                </div>
                <div className="host-v tnum">{fmtInt(h.views)}</div>
                <div className="host-s tnum">{pct1(h.share)}%</div>
              </div>
            );
          })}
        </div>
        {hosts.length > TOP_N && (
          <button type="button" className="btn sm host-more" onClick={() => setExpanded((e) => !e)}>
            {expanded ? "접기" : `더 보기 (${hosts.length - TOP_N}개)`}
          </button>
        )}
      </>
    );
  };

  const donutBody = () => {
    if (loading && !data) return <SkelBlock height={360} />;
    if (error && !data) return <RegionError message={error} onRetry={retry} />;
    if (!donut || donut.total === 0) return <MiniEmpty title="데이터 없음" />;
    return (
      <div className="donut-wrap">
        <div className="donut-ring">
          <svg viewBox="0 0 140 140">
            <g transform="rotate(-90 70 70)">
              {donut.segs.map((s) => (
                <circle
                  key={s.k}
                  className="dseg"
                  r={DONUT_R}
                  cx="70"
                  cy="70"
                  fill="none"
                  stroke={srcColor(s.k)}
                  strokeWidth="20"
                  strokeDasharray={`${s.len.toFixed(2)} ${(DONUT_C - s.len).toFixed(2)}`}
                  strokeDashoffset={(-s.offset).toFixed(2)}
                />
              ))}
            </g>
          </svg>
          <div className="donut-center">
            <b className="tnum">{fmtInt(donut.total)}</b>
            <span>총 조회수</span>
          </div>
        </div>
        <div className="donut-legend">
          {donut.segs.map((s) => (
            <div className="lg-row" key={s.k}>
              <span className="lg-dot" style={{ background: srcColor(s.k) }} />
              <span className="lg-lbl">{srcLabel(s.k)}</span>
              <span className="lg-v tnum">{fmtInt(s.v)}</span>
              <span className="lg-p tnum">{pct1(s.pct)}%</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="card">
        <div className="card-head">
          <h3>유입 사이트</h3>
          <InternalToggle checked={includeInternal} onToggle={onToggleInternal} />
        </div>
        <div className="card-pad">{hostsBody()}</div>
      </div>
      <div className="card">
        <div className="card-head">
          <h3>유입 성격</h3>
          <InternalToggle checked={includeInternal} onToggle={onToggleInternal} />
        </div>
        <div className="card-pad">{donutBody()}</div>
      </div>
    </>
  );
}
