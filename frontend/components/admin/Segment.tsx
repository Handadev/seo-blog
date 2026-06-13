/*
 * 세그먼트 토글 (M6 — T6.15). 레퍼런스 .seg 패턴. controlled.
 *
 *   <Segment value={status} onChange={setStatus} options={[
 *     {value:"ALL",label:"전체"}, {value:"PUBLISHED",label:"발행"} ]} />
 */
"use client";

export interface SegmentOption<V extends string> {
  value: V;
  label: string;
}

export interface SegmentProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: SegmentOption<V>[];
  /** on 상태를 accent 배경으로(기본 surface). */
  accent?: boolean;
}

export function Segment<V extends string>({
  value,
  onChange,
  options,
  accent = false,
}: SegmentProps<V>) {
  return (
    <div className={`seg${accent ? " accent" : ""}`} role="tablist">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={opt.value === value}
          className={opt.value === value ? "on" : ""}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
