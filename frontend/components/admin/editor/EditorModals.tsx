/*
 * 에디터 본문 삽입 모달 (M6 — T6.20, screen-spec §5.4.5).
 *
 *  - LinkModal : 표시 텍스트 + URL(필수) + 새 탭 + nofollow(기본 ON, 광고·제휴 권장).
 *  - CtaModal / EmbedModal : 버튼·임베드 삽입.
 *
 * 이미지 업로드 모달은 M13 미디어 라이브러리로 이관됨(MediaLibrary.tsx 의 MediaUploadModal).
 *
 * 폼 상태는 내부 Form 컴포넌트가 보유하고 props 로 초기화한다. 열릴 때마다 fresh 하게 시작하도록
 * open 시에만 Form 을 마운트한다(reset-on-open 을 effect 없이 remount 로 처리).
 */
"use client";

import { useState } from "react";
import { Modal } from "@/components/admin";
import type { CtaColor, CtaSize, CtaWidth } from "./nodes";

// ── 체크박스(레퍼런스 .cbx) ───────────────────────────────────
function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-8">
      <button
        type="button"
        className={`cbx${checked ? " on" : ""}`}
        role="checkbox"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
          <path d="M5 13l4 4L19 7" />
        </svg>
      </button>
      <span
        style={{ fontSize: "13.5px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}
        onClick={() => onChange(!checked)}
      >
        {label}
      </span>
    </div>
  );
}

// ── 링크 모달 ─────────────────────────────────────────────────
export interface LinkSubmit {
  text: string;
  href: string;
  newTab: boolean;
  nofollow: boolean;
}

export function LinkModal({
  open,
  onClose,
  defaultText,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  defaultText: string;
  onSubmit: (v: LinkSubmit) => void;
}) {
  // open 시에만 Form 마운트 → 매 오픈마다 props 로 초기화된 새 상태.
  return open ? (
    <LinkForm defaultText={defaultText} onClose={onClose} onSubmit={onSubmit} />
  ) : null;
}

function LinkForm({
  defaultText,
  onClose,
  onSubmit,
}: {
  defaultText: string;
  onClose: () => void;
  onSubmit: (v: LinkSubmit) => void;
}) {
  const [text, setText] = useState(defaultText ?? "");
  const [href, setHref] = useState("https://");
  const [newTab, setNewTab] = useState(true);
  const [nofollow, setNofollow] = useState(true); // 기본 ON(X-31 광고·제휴 권장).

  const valid = href.trim() !== "" && href.trim() !== "https://";

  return (
    <Modal
      open
      onClose={onClose}
      title="링크 삽입"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>취소</button>
          <button
            type="button"
            className="btn primary"
            disabled={!valid}
            onClick={() => onSubmit({ text: text.trim(), href: href.trim(), newTab, nofollow })}
          >
            삽입
          </button>
        </>
      }
    >
      <div className="field">
        <label className="label">표시 텍스트</label>
        <input
          className="input"
          placeholder="링크로 표시할 문구"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <div className="field">
        <label className="label">URL <span className="req">*</span></label>
        <input
          className="input mono"
          style={{ fontSize: "12.5px" }}
          placeholder="https://"
          value={href}
          onChange={(e) => setHref(e.target.value)}
        />
      </div>
      <div className="field" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Checkbox checked={newTab} onChange={setNewTab} label="새 탭에서 열기" />
        <Checkbox checked={nofollow} onChange={setNofollow} label="nofollow 추가" />
        <p className="hint" style={{ margin: 0 }}>
          광고·제휴·신뢰할 수 없는 외부 링크에는 nofollow를 권장합니다.
        </p>
      </div>
    </Modal>
  );
}

// ── CTA 버튼 모달 ─────────────────────────────────────────────
export interface CtaSubmit {
  label: string;
  href: string;
  color: CtaColor;
  size: CtaSize;
  width: CtaWidth;
  nofollow: boolean;
}

// 프리셋 선택지(라벨·값). 색 3종·크기 3종 — 발행 클래스는 nodes.ts 가 결정(고정 계약).
const CTA_COLOR_OPTS: { v: CtaColor; label: string }[] = [
  { v: "accent", label: "강조" },
  { v: "neutral", label: "기본" },
  { v: "outline", label: "외곽선" },
];
const CTA_SIZE_OPTS: { v: CtaSize; label: string }[] = [
  { v: "sm", label: "작게" },
  { v: "md", label: "보통" },
  { v: "lg", label: "크게" },
];
const CTA_WIDTH_OPTS: { v: CtaWidth; label: string }[] = [
  { v: "auto", label: "자동" },
  { v: "full", label: "꽉 채움" },
];

// 프리셋 토글 그룹(세그먼트). 선택 항목에 .on 부여(admin.css .tt-seg).
function CtaSegment<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      <label className="label">{label}</label>
      <div className="tt-seg" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            className={`tt-seg-btn${value === o.v ? " on" : ""}`}
            onClick={() => onChange(o.v)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CtaModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (v: CtaSubmit) => void;
}) {
  return open ? <CtaForm onClose={onClose} onSubmit={onSubmit} /> : null;
}

function CtaForm({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (v: CtaSubmit) => void;
}) {
  const [label, setLabel] = useState("자세히 보기");
  const [href, setHref] = useState("https://");
  const [color, setColor] = useState<CtaColor>("accent");
  const [size, setSize] = useState<CtaSize>("md");
  const [width, setWidth] = useState<CtaWidth>("auto");
  const [nofollow, setNofollow] = useState(true); // 기본 ON(X-31 광고·제휴 권장, 링크와 동형).

  const valid = label.trim() !== "" && href.trim() !== "" && href.trim() !== "https://";

  return (
    <Modal
      open
      onClose={onClose}
      title="버튼(CTA) 삽입"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>취소</button>
          <button
            type="button"
            className="btn primary"
            disabled={!valid}
            onClick={() => onSubmit({ label: label.trim(), href: href.trim(), color, size, width, nofollow })}
          >
            삽입
          </button>
        </>
      }
    >
      <div className="field">
        <label className="label">버튼 텍스트 <span className="req">*</span></label>
        <input
          className="input"
          placeholder="예: 사전계약 알림 신청"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className="field">
        <label className="label">링크 URL <span className="req">*</span></label>
        <input
          className="input mono"
          style={{ fontSize: "12.5px" }}
          placeholder="https://"
          value={href}
          onChange={(e) => setHref(e.target.value)}
        />
      </div>
      <CtaSegment label="색" value={color} options={CTA_COLOR_OPTS} onChange={setColor} />
      <CtaSegment label="크기" value={size} options={CTA_SIZE_OPTS} onChange={setSize} />
      <CtaSegment label="너비" value={width} options={CTA_WIDTH_OPTS} onChange={setWidth} />
      <div className="field" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Checkbox checked={nofollow} onChange={setNofollow} label="nofollow 추가" />
        <p className="hint" style={{ margin: 0 }}>
          광고·제휴·신뢰할 수 없는 외부 링크로 향하는 버튼에는 nofollow를 권장합니다.
        </p>
      </div>
      {/* 미리보기 — 선택 프리셋이 적용된 버튼(공개·에디터와 동일 클래스). */}
      <div className="field">
        <label className="label">미리보기</label>
        <div className="prose-preview" style={{ padding: "4px 0" }}>
          <a
            className={[
              "btn",
              `btn-${color}`,
              size === "md" ? "" : `btn-${size}`,
              width === "full" ? "btn-block" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={(e) => e.preventDefault()}
          >
            {(label.trim() || "버튼") + " →"}
          </a>
        </div>
        <p className="hint">버튼은 본문에 <code>a.btn</code> 으로 삽입됩니다.</p>
      </div>
    </Modal>
  );
}

// ── 임베드 모달 ───────────────────────────────────────────────
export function EmbedModal({
  open,
  onClose,
  validate,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  /** URL → embed src(null=미지원). 호스트 화이트리스트 검증(toEmbedSrc). */
  validate: (url: string) => string | null;
  onSubmit: (url: string) => void;
}) {
  return open ? (
    <EmbedForm onClose={onClose} validate={validate} onSubmit={onSubmit} />
  ) : null;
}

function EmbedForm({
  onClose,
  validate,
  onSubmit,
}: {
  onClose: () => void;
  validate: (url: string) => string | null;
  onSubmit: (url: string) => void;
}) {
  const [url, setUrl] = useState("");
  const trimmed = url.trim();
  const ok = trimmed !== "" && validate(trimmed) !== null;
  const showErr = trimmed !== "" && !ok;

  return (
    <Modal
      open
      onClose={onClose}
      title="임베드 삽입"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>취소</button>
          <button
            type="button"
            className="btn primary"
            disabled={!ok}
            onClick={() => onSubmit(trimmed)}
          >
            삽입
          </button>
        </>
      }
    >
      <div className="field">
        <label className="label">동영상 URL <span className="req">*</span></label>
        <input
          className={`input mono${showErr ? " err" : ""}`}
          style={{ fontSize: "12.5px" }}
          placeholder="https://www.youtube.com/watch?v=…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-invalid={showErr}
        />
        {showErr ? (
          <p className="hint" style={{ color: "var(--danger)" }}>
            YouTube · Vimeo 링크만 지원합니다.
          </p>
        ) : (
          <p className="hint">YouTube · Vimeo 링크를 붙여넣으면 안전한 임베드로 변환됩니다.</p>
        )}
      </div>
    </Modal>
  );
}

// ── raw HTML 블록 모달(M25) — 관리자 자유 HTML/CSS. JS 는 발행 시 제거됨(안내). ──
export function RawHtmlModal({
  open,
  onClose,
  initialHtml,
  editing,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  /** 편집 모드 시 기존 블록의 HTML(삽입 모드면 ""). */
  initialHtml: string;
  /** 편집 모드 여부(버튼 라벨·제목용). */
  editing: boolean;
  onSubmit: (html: string) => void;
}) {
  return open ? (
    <RawHtmlForm
      initialHtml={initialHtml}
      editing={editing}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  ) : null;
}

function RawHtmlForm({
  initialHtml,
  editing,
  onClose,
  onSubmit,
}: {
  initialHtml: string;
  editing: boolean;
  onClose: () => void;
  onSubmit: (html: string) => void;
}) {
  const [html, setHtml] = useState(initialHtml ?? "");
  const trimmed = html.trim();

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? "HTML 블록 편집" : "HTML 블록 삽입"}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>취소</button>
          <button
            type="button"
            className="btn primary"
            disabled={trimmed === ""}
            onClick={() => onSubmit(trimmed)}
          >
            {editing ? "수정" : "삽입"}
          </button>
        </>
      }
    >
      <div className="field">
        <label className="label">HTML 코드</label>
        <textarea
          className="input mono"
          style={{ fontSize: "12.5px", minHeight: 220, resize: "vertical", lineHeight: 1.5 }}
          placeholder={"<div style=\"display:flex;gap:12px\">\n  <div>표·박스·버튼 등 자유 HTML/CSS</div>\n</div>"}
          value={html}
          onChange={(e) => setHtml(e.target.value)}
          spellCheck={false}
          aria-label="HTML 코드"
        />
        <p className="hint">
          표·박스·버튼 등 자유 HTML/CSS 를 넣을 수 있습니다. 보안상 <code>&lt;script&gt;</code>·이벤트 핸들러(onclick 등)·
          <code>&lt;style&gt;</code> 태그·<code>javascript:</code> 링크는 발행 시 자동 제거됩니다(JS 실행 불가).
        </p>
      </div>
    </Modal>
  );
}
