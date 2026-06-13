/*
 * 핵심 스펙 4종 (screen-spec §4.4 — quick-specs, 레퍼런스 .qs k/v ×4).
 *
 * quick_specs[] 를 [라벨(.k) / 값(.v)] 그리드로 렌더한다. 비면 블록 생략.
 */
import type { QuickSpec } from "@/lib/types";

export function QuickSpecs({ items }: { items: QuickSpec[] }) {
  if (items.length === 0) return null;
  return (
    <div className="quick-specs">
      {items.map((qs, i) => (
        <div className="qs" key={i}>
          <div className="k">{qs.label}</div>
          <div className="v">{qs.value}</div>
        </div>
      ))}
    </div>
  );
}
