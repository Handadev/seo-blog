/*
 * 관리자 통계 페이지 — /admin/stats (M26 T26.7, design-brief-m26-stats.md). SUPER_ADMIN 전용.
 *
 * "내 글이 얼마나 읽히고 어디서 들어오는가"를 확인하는 조용한 운영 도구. 5개 영역(요약 카드·
 * 추이·유입 사이트·유입 성격·글별 테이블) + 글 상세 드로어. 각 영역은 자기 파라미터로 독립
 * 조회한다(전체 스피너 없음):
 *  - 기간 프리셋/커스텀 변경 → from/to 변경 → 5영역 전부 재조회
 *  - 단위(일/주/월) → 추이·드로어만(from/to 무변, gran 만 변)
 *  - 내부 이동 포함 → 유입 2영역만(includeInternal 만 변)
 *  - 정렬·페이지 → 테이블만
 * 이 페이지는 공유 상태(기간·단위·토글·정렬·페이지·드로어)만 관리하고 각 하위 컴포넌트가
 * useStatsResource 로 자기 데이터를 가져간다(lib/admin/stats 직접 import — M7-FE-1 배럴 회피).
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell, Topbar } from "@/components/admin";
import type { Granularity, PostSort } from "@/lib/admin/stats";
import { getStatsSummary } from "@/lib/admin/stats";
import type { Preset } from "@/components/admin/stats/types";
import {
  fromISO,
  granEnabled,
  largestEnabledGran,
  presetRange,
  spanDays,
} from "@/components/admin/stats/util";
import { useStatsResource } from "@/components/admin/stats/use-stats-resource";
import { StatsControls } from "@/components/admin/stats/StatsControls";
import { SummaryCards } from "@/components/admin/stats/SummaryCards";
import { TrendChart } from "@/components/admin/stats/TrendChart";
import { Influx } from "@/components/admin/stats/Influx";
import { PostsTable } from "@/components/admin/stats/PostsTable";
import { PostDrawer } from "@/components/admin/stats/PostDrawer";

const MAX_RANGE_DAYS = 730;

const INITIAL = presetRange(30);

export default function StatsPage() {
  const [preset, setPreset] = useState<Preset>("30");
  const [from, setFrom] = useState(INITIAL.from);
  const [to, setTo] = useState(INITIAL.to);

  // 사용자 지정 입력 드래프트(유효할 때만 from/to 로 반영).
  const [customFrom, setCustomFrom] = useState(INITIAL.from);
  const [customTo, setCustomTo] = useState(INITIAL.to);
  const [customError, setCustomError] = useState<string | null>(null);

  const [gran, setGran] = useState<Granularity>("day");
  const [includeInternal, setIncludeInternal] = useState(false);
  const [sort, setSort] = useState<PostSort>("views");
  const [page, setPage] = useState(0);
  const [openPostId, setOpenPostId] = useState<number | null>(null);

  // 요약은 페이지가 조회한다 — statsSince 를 컨트롤바 ⓘ·배너·카드가 공유하기 때문.
  const summaryRes = useStatsResource(
    () => getStatsSummary(from, to),
    [from, to],
    "요약을 불러오지 못했습니다",
  );
  const summary = summaryRes.data;

  // 기간을 실제로 적용(페이지·단위 폴백 포함).
  const applyRange = useCallback((f: string, t: string) => {
    setFrom(f);
    setTo(t);
    setPage(0);
    setGran((g) => (granEnabled(g, f, t) ? g : largestEnabledGran(f, t)));
  }, []);

  const onPreset = useCallback(
    (p: Preset) => {
      setPreset(p);
      if (p === "custom") {
        // 현재 범위를 입력값으로 채우고 데이터는 유지(사용자가 편집해 확정할 때 반영).
        setCustomFrom(from);
        setCustomTo(to);
        setCustomError(null);
        return;
      }
      const days = p === "7" ? 7 : p === "90" ? 90 : 30;
      const r = presetRange(days);
      applyRange(r.from, r.to);
    },
    [from, to, applyRange],
  );

  // 두 입력 중 하나가 바뀔 때 검증 후 유효하면 적용.
  const tryApplyCustom = useCallback(
    (nf: string, nt: string) => {
      if (!nf || !nt) {
        setCustomError(null);
        return;
      }
      if (fromISO(nf) > fromISO(nt)) {
        setCustomError("시작일이 종료일보다 늦습니다.");
        return;
      }
      if (spanDays(nf, nt) > MAX_RANGE_DAYS) {
        setCustomError(`조회 기간은 최대 ${MAX_RANGE_DAYS}일까지 가능합니다.`);
        return;
      }
      setCustomError(null);
      applyRange(nf, nt);
    },
    [applyRange],
  );

  const onCustomFrom = useCallback(
    (v: string) => {
      setCustomFrom(v);
      tryApplyCustom(v, customTo);
    },
    [customTo, tryApplyCustom],
  );
  const onCustomTo = useCallback(
    (v: string) => {
      setCustomTo(v);
      tryApplyCustom(customFrom, v);
    },
    [customFrom, tryApplyCustom],
  );

  const onSort = useCallback((col: PostSort) => {
    setSort(col);
    setPage(0);
  }, []);

  // 드로어 열림 상태를 URL(?post=)에 반영 — 새로고침·공유 시 복원.
  const openPost = useCallback((id: number) => {
    setOpenPostId(id);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("post", String(id));
      window.history.replaceState(null, "", u);
    } catch {
      /* URL 갱신 실패는 무시(드로어 자체는 열림). */
    }
  }, []);

  const closePost = useCallback(() => {
    setOpenPostId(null);
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("post");
      window.history.replaceState(null, "", u);
    } catch {
      /* 무시. */
    }
  }, []);

  // 최초 진입 시 ?post= 복원.
  useEffect(() => {
    try {
      const raw = new URL(window.location.href).searchParams.get("post");
      const id = raw ? Number(raw) : NaN;
      if (Number.isFinite(id) && id > 0) setOpenPostId(id);
    } catch {
      /* 무시. */
    }
  }, []);

  const statsSince = summary?.statsSince ?? null;
  const showBanner = statsSince !== null && from < statsSince;

  return (
    <AdminShell>
      <Topbar title="통계" />
      <main className="page-body">
        <div className="page-h">
          <h1>통계</h1>
          <p>내 글이 얼마나 읽히고 어디서 들어오는지 확인하세요.</p>
        </div>

        <StatsControls
          preset={preset}
          onPreset={onPreset}
          from={from}
          to={to}
          customFrom={customFrom}
          customTo={customTo}
          customError={customError}
          onCustomFrom={onCustomFrom}
          onCustomTo={onCustomTo}
          gran={gran}
          onGran={setGran}
          statsSince={statsSince}
        />

        {showBanner && statsSince && (
          <div className="stat-inline-banner">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5M12 8h.01" />
            </svg>
            <span>
              일별 통계는 <b>{statsSince}</b>부터 집계됩니다. 그 이전 조회수는{" "}
              <b>‘총 누적 조회수’</b>에만 포함되며, 그래프에서는 0으로 표시됩니다.
            </span>
          </div>
        )}

        <SummaryCards
          summary={summary}
          loading={summaryRes.loading}
          error={summaryRes.error}
          onRetry={summaryRes.retry}
        />

        <div style={{ marginTop: 20 }}>
          <TrendChart from={from} to={to} gran={gran} />
        </div>

        <div className="influx-grid">
          <Influx
            from={from}
            to={to}
            includeInternal={includeInternal}
            onToggleInternal={() => setIncludeInternal((v) => !v)}
          />
        </div>

        <div style={{ marginTop: 20 }}>
          <div className="page-h" style={{ marginBottom: 12 }}>
            <h1 style={{ fontSize: 16 }}>글별 조회수</h1>
          </div>
          <PostsTable
            from={from}
            to={to}
            page={page}
            sort={sort}
            onPageChange={setPage}
            onSort={onSort}
            onOpenPost={openPost}
          />
        </div>
      </main>

      <PostDrawer postId={openPostId} from={from} to={to} gran={gran} onClose={closePost} />
    </AdminShell>
  );
}
