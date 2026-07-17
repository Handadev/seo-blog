/*
 * 통계 영역별 상태 블록 (M26, design-brief §6). 전체 화면 스피너 금지 —
 * 각 영역이 스켈레톤/빈/에러를 독립적으로 표시하고, 에러는 해당 영역만 다시 시도한다.
 */
"use client";

/** 영역 내 빈 상태(레퍼런스 .mini-empty). */
export function MiniEmpty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mini-empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <path d="M3 3v18h18" />
        <path d="M7 14l3-3 3 3 4-5" />
      </svg>
      <div className="me-t">{title}</div>
      {sub && <div className="me-s">{sub}</div>}
    </div>
  );
}

/** 영역 내 에러 + 다시 시도(해당 영역만 재조회). */
export function RegionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mini-empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <path d="M12 9v4M12 17h.01" />
      </svg>
      <div className="me-t">{message}</div>
      <div className="me-s">
        <button type="button" className="btn sm" onClick={onRetry} style={{ marginTop: 8 }}>
          다시 시도
        </button>
      </div>
    </div>
  );
}

/** 사각 스켈레톤(카드/차트 자리). */
export function SkelBlock({ height }: { height: number }) {
  return <div className="skel" style={{ height, borderRadius: 8 }} />;
}
