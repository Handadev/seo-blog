/*
 * 리뷰 입력 폼 (M6 — T6.20, screen-spec §5.4.2 리뷰 입력 폼).
 *
 * 리뷰 토글 ON(type=REVIEW) 시 본문 패널 상단에 노출. review_detail 전 항목 입력:
 *  대상명·총점(0.5단위+별 미리보기)·항목별 점수(막대)·장단점·퀵스펙·스펙표(플랫)·총평 제목/요약.
 * 스펙표는 편집 중 플랫 키-값, 저장 시 단일 그룹 래핑(X-26) — 이 컴포넌트는 플랫 상태만 다룬다.
 *
 * controlled — value(ReviewFormState) + onChange. 레퍼런스 카드(.card .rep-row .score-bar) 재사용.
 */
"use client";

import type { ReviewFormState } from "./form-types";
import type { ScoreBar, QuickSpec } from "@/lib/types";
import { starString } from "@/components/public/review";
import { IconMinus } from "./editor-icons";
import { IconPlus } from "@/components/admin";

/** score/5×100 클램프(막대 미리보기). */
function barWidth(score: string): string {
  const n = Number(score);
  if (Number.isNaN(n)) return "0%";
  return `${Math.max(0, Math.min(100, (n / 5) * 100))}%`;
}

export function ReviewForm({
  value,
  onChange,
  titleFallback,
}: {
  value: ReviewFormState;
  onChange: (next: ReviewFormState) => void;
  /** 대상명 미입력 시 폴백 안내용 글 제목. */
  titleFallback: string;
}) {
  const set = <K extends keyof ReviewFormState>(key: K, v: ReviewFormState[K]) =>
    onChange({ ...value, [key]: v });

  const score = Number(value.overallScore);

  return (
    <div className="card" style={{ order: -1 }}>
      <div className="card-head">
        <h3>리뷰 · 스펙 정보</h3>
        <span className="more faint">본문 상단에 표시됩니다</span>
      </div>
      <div className="card-pad">
        {/* 대상명 */}
        <div className="field">
          <label className="label">리뷰 대상명</label>
          <input
            className="input"
            placeholder={titleFallback ? `미입력 시 "${titleFallback}" 사용` : "리뷰 대상(예: 아이오닉 9)"}
            value={value.subjectName}
            onChange={(e) => set("subjectName", e.target.value)}
          />
          <p className="hint">별점 리치결과(JSON-LD)에 쓰입니다. 미입력 시 제목을 사용합니다.</p>
        </div>

        {/* 총점 + 별 미리보기 */}
        <div className="field">
          <label className="label">총점 <span className="faint" style={{ fontWeight: 500 }}>(0~5, 0.5 단위)</span></label>
          <div className="flex items-center gap-12">
            <input
              className="input"
              type="number"
              min={0}
              max={5}
              step={0.5}
              value={value.overallScore}
              onChange={(e) => set("overallScore", e.target.value)}
              style={{ width: 90 }}
            />
            <span style={{ fontSize: 15, fontWeight: 700 }}>/ 5</span>
            <span className="stars" aria-label={`별점 ${Number.isNaN(score) ? 0 : score}점`}>
              {Number.isNaN(score) ? "" : starString(score)}
            </span>
          </div>
        </div>

        {/* 총평 제목·요약 */}
        <div className="field">
          <label className="label">총평 제목</label>
          <input
            className="input"
            placeholder="한 줄 총평(예: 가족용 전기 SUV의 새 기준)"
            value={value.verdictTitle}
            onChange={(e) => set("verdictTitle", e.target.value)}
          />
        </div>
        <div className="field">
          <label className="label">총평 요약</label>
          <textarea
            className="textarea"
            style={{ minHeight: 64 }}
            placeholder="총평 본문 요약"
            value={value.verdictSummary}
            onChange={(e) => set("verdictSummary", e.target.value)}
          />
        </div>

        {/* 항목별 점수 */}
        <div className="field">
          <label className="label">항목별 점수</label>
          <RepeatList<ScoreBar>
            items={value.scoreBars}
            onChange={(rows) => set("scoreBars", rows)}
            blank={{ label: "", score: "3.0" }}
            addLabel="항목 추가"
            render={(row, update) => (
              <>
                <input
                  className="input kv-key"
                  placeholder="항목명"
                  value={row.label}
                  onChange={(e) => update({ ...row, label: e.target.value })}
                />
                <div className="score-bar" style={{ flex: 1 }}>
                  <i style={{ width: barWidth(row.score) }} />
                </div>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={5}
                  step={0.5}
                  value={row.score}
                  onChange={(e) => update({ ...row, score: e.target.value })}
                  style={{ width: 74 }}
                />
              </>
            )}
          />
        </div>

        {/* 장점/단점 */}
        <div className="grid-2">
          <div className="field">
            <label className="label" style={{ color: "var(--ok)" }}>좋았던 점</label>
            <RepeatList<string>
              items={value.pros}
              onChange={(rows) => set("pros", rows)}
              blank=""
              addLabel="추가"
              render={(row, update) => (
                <input
                  className="input"
                  placeholder="좋았던 점"
                  value={row}
                  onChange={(e) => update(e.target.value)}
                />
              )}
            />
          </div>
          <div className="field">
            <label className="label" style={{ color: "var(--danger)" }}>아쉬운 점</label>
            <RepeatList<string>
              items={value.cons}
              onChange={(rows) => set("cons", rows)}
              blank=""
              addLabel="추가"
              render={(row, update) => (
                <input
                  className="input"
                  placeholder="아쉬운 점"
                  value={row}
                  onChange={(e) => update(e.target.value)}
                />
              )}
            />
          </div>
        </div>

        {/* 퀵스펙 / 스펙표 */}
        <div className="grid-2">
          <div className="field">
            <label className="label">퀵스펙 (키-값)</label>
            <KvList items={value.quickSpecs} onChange={(rows) => set("quickSpecs", rows)} />
          </div>
          <div className="field">
            <label className="label">스펙표 (키-값)</label>
            <KvList items={value.specRows} onChange={(rows) => set("specRows", rows)} />
            <p className="hint">저장 시 단일 그룹으로 묶여 상세 페이지 스펙표에 표시됩니다.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 키-값(QuickSpec) 반복 리스트 — 퀵스펙·스펙표 공용. */
function KvList({
  items,
  onChange,
}: {
  items: QuickSpec[];
  onChange: (rows: QuickSpec[]) => void;
}) {
  return (
    <RepeatList<QuickSpec>
      items={items}
      onChange={onChange}
      blank={{ label: "", value: "" }}
      addLabel="추가"
      render={(row, update) => (
        <>
          <input
            className="input kv-key"
            placeholder="항목"
            value={row.label}
            onChange={(e) => update({ ...row, label: e.target.value })}
          />
          <input
            className="input"
            placeholder="값"
            value={row.value}
            onChange={(e) => update({ ...row, value: e.target.value })}
          />
        </>
      )}
    />
  );
}

/**
 * 범용 반복 행 리스트(레퍼런스 data-rep-list). 행 렌더는 render 콜백으로 주입.
 * 각 행 끝에 삭제 버튼, 하단에 추가 버튼.
 */
function RepeatList<T>({
  items,
  onChange,
  blank,
  addLabel,
  render,
}: {
  items: T[];
  onChange: (rows: T[]) => void;
  blank: T;
  addLabel: string;
  render: (row: T, update: (next: T) => void) => React.ReactNode;
}) {
  const updateAt = (i: number, next: T) => {
    const copy = items.slice();
    copy[i] = next;
    onChange(copy);
  };
  const removeAt = (i: number) => onChange(items.filter((_, idx) => idx !== i));
  const add = () => onChange([...items, structuredCloneSafe(blank)]);

  return (
    <div>
      {items.map((row, i) => (
        <div className="rep-row" key={i}>
          {render(row, (next) => updateAt(i, next))}
          <button
            type="button"
            className="icon-btn sm bare"
            aria-label="행 삭제"
            onClick={() => removeAt(i)}
          >
            <IconMinus />
          </button>
        </div>
      ))}
      <button type="button" className="btn sm" onClick={add}>
        <IconPlus />
        {addLabel}
      </button>
    </div>
  );
}

/** blank 가 객체면 얕은 복제, 원시값이면 그대로(새 행 독립 보장). */
function structuredCloneSafe<T>(v: T): T {
  return typeof v === "object" && v !== null ? ({ ...v } as T) : v;
}
