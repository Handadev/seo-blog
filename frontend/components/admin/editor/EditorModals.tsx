/*
 * 에디터 본문 삽입 모달 (M6 — T6.20, screen-spec §5.4.5).
 *
 *  - LinkModal : 표시 텍스트 + URL(필수) + 새 탭 + nofollow(기본 ON, 광고·제휴 권장).
 *  - ImageModal: 드롭존(JPG·PNG·WebP·GIF, 10MB) + alt → 업로드 콜백. 저장 포맷 선택 UI 폐기(X-25).
 *
 * 폼 상태는 내부 Form 컴포넌트가 보유하고 props 로 초기화한다. 열릴 때마다 fresh 하게 시작하도록
 * open 시에만 Form 을 마운트한다(reset-on-open 을 effect 없이 remount 로 처리).
 */
"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/admin";
import { IconUpload } from "./editor-icons";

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

// ── 이미지 모달 ───────────────────────────────────────────────
/** 저장 포맷 개별 override 옵션. "auto" = 사이트 설정 기본값 사용. */
type ImageFormat = "auto" | "webp" | "avif" | "original";

const FORMAT_OPTIONS: { value: ImageFormat; label: string }[] = [
  { value: "auto", label: "자동" },
  { value: "webp", label: "WebP" },
  { value: "avif", label: "AVIF" },
  { value: "original", label: "원본 유지" },
];

export function ImageModal({
  open,
  onClose,
  onUpload,
  accept,
}: {
  open: boolean;
  onClose: () => void;
  onUpload: (file: File, alt: string, format: ImageFormat) => void | Promise<void>;
  accept: string;
}) {
  return open ? (
    <ImageForm onClose={onClose} onUpload={onUpload} accept={accept} />
  ) : null;
}

function ImageForm({
  onClose,
  onUpload,
  accept,
}: {
  onClose: () => void;
  onUpload: (file: File, alt: string, format: ImageFormat) => void | Promise<void>;
  accept: string;
}) {
  const [alt, setAlt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState<ImageFormat>("auto");
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = (f: File | null | undefined) => {
    if (f) setFile(f);
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    await onUpload(file, alt.trim(), format);
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="이미지 업로드"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>취소</button>
          <button
            type="button"
            className="btn primary"
            disabled={!file || busy}
            onClick={submit}
          >
            {busy ? "업로드 중…" : "삽입"}
          </button>
        </>
      }
    >
      <div
        className={`dropzone${drag ? " drag" : ""}`}
        style={{ marginBottom: 16, cursor: "pointer" }}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files?.[0]);
        }}
        role="button"
        tabIndex={0}
        aria-label="이미지 선택"
      >
        <div className="dz-ico"><IconUpload /></div>
        <div className="dz-main">
          {file ? file.name : "파일을 끌어다 놓거나 클릭해 선택"}
        </div>
        <div className="dz-sub">JPG · PNG · WebP · GIF · 최대 10MB</div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <div className="field">
        <label className="label">대체 텍스트 (alt)</label>
        <input
          className="input"
          placeholder="이미지를 설명하는 문구"
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
        />
        <p className="hint">검색·접근성을 위해 이미지 내용을 한 줄로 설명하세요.</p>
      </div>
      <div className="field">
        <label className="label">
          저장 포맷{" "}
          <span className="faint" style={{ fontWeight: 500 }}>(개별 override)</span>
        </label>
        <div className="seg-full">
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={format === opt.value ? "on" : ""}
              onClick={() => setFormat(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="hint">
          기본 변환 포맷은 <b>사이트 설정 › 미디어</b>를 따릅니다. 투명 PNG·애니메이션 등
          예외일 때만 변경하세요.
        </p>
      </div>
    </Modal>
  );
}

// ── CTA 버튼 모달 ─────────────────────────────────────────────
export interface CtaSubmit {
  label: string;
  href: string;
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
            onClick={() => onSubmit({ label: label.trim(), href: href.trim() })}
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
