/*
 * 글 상세 드로어 (M26, design-brief §3). 테이블 행 클릭 시 오른쪽 슬라이드인.
 * 페이지의 기간/단위를 그대로 따른다 — postId·from·to·gran 이 바뀌면 재조회한다.
 * Esc·배경 클릭·닫기(×)로 닫힘. 열림 상태는 페이지가 URL(?post=)에 반영한다.
 */
"use client";

import { useEffect, useMemo } from "react";
import type { Granularity, PostStatDetail, TimeseriesBucket } from "@/lib/admin/stats";
import { getStatsPostDetail } from "@/lib/admin/stats";
import { IconClose, IconEye, IconEdit } from "@/components/admin/icons";
import { SOURCE_META, fmtInt, granLabel, pct1, publishedDate, srcColor, srcLabel } from "./util";
import { useStatsResource } from "./use-stats-resource";
import { RegionError, SkelBlock } from "./RegionStates";

const CW = 380;
const CH = 130;
const CPT = 8;
const CPB = 18;
const CPL = 6;
const CPR = 6;
const CIW = CW - CPL - CPR;
const CIH = CH - CPT - CPB;

function DrawerChart({ buckets }: { buckets: TimeseriesBucket[] }) {
  const geo = useMemo(() => {
    const n = buckets.length;
    let max = 1;
    for (const b of buckets) max = Math.max(max, b.views);
    if (n === 0 || max <= 1) {
      const allZero = buckets.every((b) => b.views === 0);
      if (n === 0 || allZero) return null;
    }
    const X = (i: number) => CPL + (n === 1 ? CIW / 2 : (CIW * i) / (n - 1));
    const Y = (v: number) => CPT + CIH - (v / max) * CIH;
    const path = buckets.map((b, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(b.views).toFixed(1)}`).join(" ");
    const area = `${path} L${X(n - 1).toFixed(1)} ${CPT + CIH} L${X(0).toFixed(1)} ${CPT + CIH} Z`;
    return { path, area };
  }, [buckets]);

  if (!geo) return <div className="dr-chart-empty">이 기간에 데이터가 없습니다</div>;
  return (
    <svg className="dr-chart" viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="none">
      <path className="area" d={geo.area} />
      <path className="line-cur" d={geo.path} />
    </svg>
  );
}

function DrawerInner({
  detail,
  gran,
}: {
  detail: PostStatDetail;
  gran: Granularity;
}) {
  const srcTotal = SOURCE_META.reduce((a, s) => a + (detail.sources[s.key] ?? 0), 0) || 1;
  const nonZero = SOURCE_META.filter((s) => (detail.sources[s.key] ?? 0) > 0);

  return (
    <div className="dr-body">
      <div className="dr-sum">
        <div className="dr-kpi">
          <span>기간 조회수</span>
          <b className="tnum">{fmtInt(detail.views)}</b>
        </div>
        <div className="dr-kpi">
          <span>총 누적</span>
          <b className="tnum">{fmtInt(detail.totalViewsAllTime)}</b>
        </div>
      </div>

      <div className="dr-sec">
        <label>
          기간 내 조회수 추이 <em>{granLabel(gran)}</em>
        </label>
        <DrawerChart buckets={detail.buckets} />
      </div>

      <div className="dr-sec">
        <label>유입 성격</label>
        <div className="stack lg">
          {nonZero.map((s) => {
            const v = detail.sources[s.key] ?? 0;
            return (
              <i
                key={s.key}
                style={{ width: `${((v / srcTotal) * 100).toFixed(2)}%`, background: srcColor(s.key) }}
              />
            );
          })}
        </div>
        <div className="dr-src-list">
          {nonZero.length === 0 ? (
            <div className="me-s" style={{ color: "var(--text-faint)", fontSize: 12.5 }}>
              이 기간에 유입 데이터가 없습니다
            </div>
          ) : (
            nonZero.map((s) => {
              const v = detail.sources[s.key] ?? 0;
              return (
                <div className="dr-src-row" key={s.key}>
                  <span className="lg-dot" style={{ background: srcColor(s.key) }} />
                  <span className="lg-lbl">{srcLabel(s.key)}</span>
                  <span className="lg-v tnum">{fmtInt(v)}</span>
                  <span className="lg-p tnum">{pct1((v / srcTotal) * 100)}%</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function DrawerContent({
  postId,
  from,
  to,
  gran,
  onClose,
}: {
  postId: number;
  from: string;
  to: string;
  gran: Granularity;
  onClose: () => void;
}) {
  const { data, loading, error, retry } = useStatsResource(
    () => getStatsPostDetail(postId, from, to, gran),
    [postId, from, to, gran],
    "글 통계를 불러오지 못했습니다",
  );

  return (
    <>
      <div className="dr-head">
        <div className="dr-htext">
          <h3>{data ? data.title : "글 통계"}</h3>
          {data && (
            <div className="dr-meta">
              {data.categoryName && <span className="chip">{data.categoryName}</span>}
              {data.publishedAt && (
                <>
                  <span className="dr-dot">·</span>
                  <span>발행 {publishedDate(data.publishedAt)}</span>
                </>
              )}
            </div>
          )}
        </div>
        <button type="button" className="icon-btn sm bare dr-close" aria-label="닫기" onClick={onClose}>
          <IconClose />
        </button>
      </div>

      {loading && !data ? (
        <div className="dr-body">
          <div className="dr-sum">
            <SkelBlock height={70} />
            <SkelBlock height={70} />
          </div>
          <SkelBlock height={130} />
        </div>
      ) : error && !data ? (
        <div className="dr-body">
          <RegionError message={error} onRetry={retry} />
        </div>
      ) : data ? (
        <DrawerInner detail={data} gran={gran} />
      ) : null}

      <div className="dr-foot">
        <a
          className="btn"
          href={data ? `/posts/${data.slug}` : "#"}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!data}
        >
          <IconEye />
          공개 페이지 보기
        </a>
        <a className="btn primary" href={data ? `/admin/posts/${data.postId}/edit` : "#"} aria-disabled={!data}>
          <IconEdit />
          글 편집
        </a>
      </div>
    </>
  );
}

export interface PostDrawerProps {
  postId: number | null;
  from: string;
  to: string;
  gran: Granularity;
  onClose: () => void;
}

export function PostDrawer({ postId, from, to, gran, onClose }: PostDrawerProps) {
  const open = postId !== null;

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      <div
        className={`stat-drawer-ov${open ? " open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`stat-drawer${open ? " open" : ""}`} aria-hidden={!open}>
        {open && postId !== null && (
          <DrawerContent postId={postId} from={from} to={to} gran={gran} onClose={onClose} />
        )}
      </aside>
    </>
  );
}
