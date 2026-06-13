/*
 * 페이지네이션 (M6 — T6.15). 레퍼런스 .pager 패턴. 0-base page(백엔드 정합).
 *
 *   <Pagination page={page} totalPages={tp} onChange={setPage} />
 */
"use client";

export interface PaginationProps {
  /** 현재 페이지(0-base). */
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  /** 현재 페이지 양옆에 표시할 페이지 수(기본 2). */
  siblings?: number;
}

export function Pagination({
  page,
  totalPages,
  onChange,
  siblings = 2,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const start = Math.max(0, page - siblings);
  const end = Math.min(totalPages - 1, page + siblings);
  const pages: number[] = [];
  for (let i = start; i <= end; i++) pages.push(i);

  return (
    <nav className="pager" aria-label="페이지">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 0}
        aria-label="이전"
      >
        ‹
      </button>
      {start > 0 && (
        <>
          <button type="button" onClick={() => onChange(0)}>
            1
          </button>
          {start > 1 && <span className="muted">…</span>}
        </>
      )}
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          className={p === page ? "on" : ""}
          aria-current={p === page ? "page" : undefined}
          onClick={() => onChange(p)}
        >
          {p + 1}
        </button>
      ))}
      {end < totalPages - 1 && (
        <>
          {end < totalPages - 2 && <span className="muted">…</span>}
          <button type="button" onClick={() => onChange(totalPages - 1)}>
            {totalPages}
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages - 1}
        aria-label="다음"
      >
        ›
      </button>
    </nav>
  );
}
