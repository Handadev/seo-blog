/*
 * 상세 스펙표 (screen-spec §4.4 — spec-table, data-model §6.4 그룹→행 2단).
 *
 * 레퍼런스 .spec-table 은 [th(라벨) / td(값)] 행 테이블. 데이터는 그룹 단위라
 * 그룹명이 있으면 그룹 헤더 행(colspan 2)으로 구분하고, 그 아래 행들을 th/td 로 렌더한다.
 * group="" 허용(헤더 행 생략). 행이 하나도 없으면 블록 생략.
 */
import { Fragment } from "react";
import type { SpecGroup } from "@/lib/types";

export function SpecTable({ groups }: { groups: SpecGroup[] }) {
  const hasRows = groups.some((g) => g.rows.length > 0);
  if (!hasRows) return null;
  return (
    <table className="spec-table">
      <tbody>
        {groups.map((group, gi) => (
          <Fragment key={gi}>
            {group.group && (
              <tr>
                <th colSpan={2} style={{ fontWeight: 700 }}>
                  {group.group}
                </th>
              </tr>
            )}
            {group.rows.map((row, ri) => (
              <tr key={ri}>
                <th>{row.label}</th>
                <td>{row.value}</td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
