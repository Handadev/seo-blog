/*
 * 테이블 (M6 — T6.15). 레퍼런스 .table-wrap/.tbl 위 얇은 구조 래퍼.
 * 헤더는 컬럼 정의로, 본문은 children(<tr> 행들)로 받는다 — 셀 렌더는 호출측 자유.
 * 정렬 가능한 헤더는 onSort 로 정렬 상태를 끌어올린다.
 *
 *   <Table columns={[
 *     {key:"title", label:"제목"},
 *     {key:"views", label:"조회", numeric:true, sortable:true},
 *   ]} sort="views" onSort={setSort}>
 *     {rows.map(r => <tr key={r.id}>…</tr>)}
 *   </Table>
 */
"use client";

import type { ReactNode } from "react";

export interface TableColumn {
  key: string;
  label: ReactNode;
  /** 우측 정렬 + tabular-nums. */
  numeric?: boolean;
  /** 좁은 컬럼(체크박스·썸네일). */
  tight?: boolean;
  /** 정렬 가능 — 클릭 시 onSort(key) 호출. */
  sortable?: boolean;
  /** th 추가 클래스. */
  className?: string;
}

export interface TableProps {
  columns: TableColumn[];
  children: ReactNode;
  /** 현재 정렬 키(헤더 표시용). */
  sort?: string;
  onSort?: (key: string) => void;
}

export function Table({ columns, children, sort, onSort }: TableProps) {
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>
            {columns.map((c) => {
              const cls = [
                c.numeric ? "num-col" : "",
                c.tight ? "check-col" : "",
                c.sortable ? "sortable" : "",
                c.className ?? "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <th
                  key={c.key}
                  className={cls || undefined}
                  onClick={
                    c.sortable && onSort ? () => onSort(c.key) : undefined
                  }
                  aria-sort={
                    c.sortable
                      ? sort === c.key
                        ? "descending"
                        : "none"
                      : undefined
                  }
                >
                  {c.label}
                  {c.sortable && sort === c.key && <span className="arr">▾</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
