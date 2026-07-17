/*
 * 통계 컨트롤 바 (M26, design-brief §2.1·§4-1·§5). 기간 프리셋 · 사용자 지정 기간 ·
 * 단위(일/주/월, 활성 규칙) · 안내 ⓘ(집계 시작일 ①·1분 지연 ③).
 * 상태는 페이지가 소유하고 이 컴포넌트는 표시·이벤트 전달만 한다.
 */
"use client";

import type { Granularity } from "@/lib/admin/stats";
import type { Preset } from "./types";
import { granDisabledReason, granEnabled, todayISO } from "./util";
import { InfoPopover } from "./InfoPopover";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "7", label: "최근 7일" },
  { value: "30", label: "최근 30일" },
  { value: "90", label: "최근 90일" },
  { value: "custom", label: "사용자 지정" },
];

const GRANS: { value: Granularity; label: string }[] = [
  { value: "day", label: "일" },
  { value: "week", label: "주" },
  { value: "month", label: "월" },
];

export interface StatsControlsProps {
  preset: Preset;
  onPreset: (p: Preset) => void;
  from: string;
  to: string;
  customFrom: string;
  customTo: string;
  customError: string | null;
  onCustomFrom: (v: string) => void;
  onCustomTo: (v: string) => void;
  gran: Granularity;
  onGran: (g: Granularity) => void;
  statsSince: string | null;
}

export function StatsControls({
  preset,
  onPreset,
  from,
  to,
  customFrom,
  customTo,
  customError,
  onCustomFrom,
  onCustomTo,
  gran,
  onGran,
  statsSince,
}: StatsControlsProps) {
  const today = todayISO();

  return (
    <div className="stat-controls">
      <div className="cg">
        <div className="seg pill">
          {PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              className={preset === p.value ? "on" : ""}
              onClick={() => onPreset(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {preset === "custom" && (
        <div className="custom-range" style={{ display: "flex" }}>
          <input
            type="date"
            value={customFrom}
            max={today}
            onChange={(e) => onCustomFrom(e.target.value)}
            aria-label="시작일"
          />
          <span className="tilde">~</span>
          <input
            type="date"
            value={customTo}
            max={today}
            onChange={(e) => onCustomTo(e.target.value)}
            aria-label="종료일"
          />
          {customError && (
            <span className="cd-err" style={{ display: "block" }}>
              {customError}
            </span>
          )}
        </div>
      )}

      <div className="cg">
        <span className="cg-label">단위</span>
        <div className="seg">
          {GRANS.map((g) => {
            const enabled = granEnabled(g.value, from, to);
            return (
              <button
                key={g.value}
                type="button"
                className={gran === g.value ? "on" : ""}
                disabled={!enabled}
                title={enabled ? "" : granDisabledReason(g.value)}
                onClick={() => enabled && onGran(g.value)}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="ctl-spacer" />

      <InfoPopover align="right" label="통계 안내">
        {statsSince ? (
          <>
            <b>일별 통계는 {statsSince}부터 집계됩니다.</b> 그 이전 조회수는 ‘총 누적 조회수’에만
            포함됩니다.
          </>
        ) : (
          <b>아직 집계된 일별 통계가 없습니다.</b>
        )}
        <br />
        <br />
        <b>조회수는 최대 1분 간격으로 반영됩니다.</b> 방금 발생한 조회는 아직 보이지 않을 수 있습니다.
      </InfoPopover>
    </div>
  );
}
