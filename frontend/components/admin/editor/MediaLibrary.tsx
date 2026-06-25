/*
 * 미디어 라이브러리 UI (M13 — editor-media.html L468·L521·L548, editor-media-permanent.js).
 *
 *  - MediaCell        : 썸네일 셀(사용중 배지·하단 파일명/메타·호버 액션 삽입/본문위치/삭제).
 *  - LibraryModal     : 검색바+업로드버튼 · 탭(전체/이 글에 사용) · 그리드 · 더 보기 · 빈 상태 3종 · foot 정보.
 *  - MediaUploadModal : 드롭존+진행(busy) · 파일명 입력(D8) · alt · 포맷 토글(seg-full, D4).
 *  - MediaDeleteModal : 파일명·경고(이 글에서도 제거) · 확인 → 삭제(409 토스트는 훅이 처리).
 *
 * 사용판정·셀 액션은 D2b(URL 매칭) 기준. 모달은 .admin-root 내부 inline 렌더(Modal — 포털 아님)라
 * 별도 .admin-root 래퍼 불필요.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/admin";
import type { ImageFormat, MediaItem } from "@/lib/admin";
import type { MediaLibraryState, MediaUploadInput } from "./use-media-library";
import {
  IconSearch,
  IconCheck,
  IconWarning,
  IconImage,
  IconUpload,
  IconBookmark,
} from "./editor-icons";

// ── 포맷·치수·크기 라벨 ────────────────────────────────────────
function dimOf(m: MediaItem): string {
  return `${m.width}×${m.height}`;
}
function sizeOf(m: MediaItem): string {
  const mb = m.sizeBytes / (1024 * 1024);
  if (mb >= 0.1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(m.sizeBytes / 1024))} KB`;
}
function fmtLabel(m: MediaItem): string {
  return m.format === "original" ? "원본" : m.format.toUpperCase();
}

// ── 썸네일 셀 ───────────────────────────────────────────────────
function MediaCell({
  m,
  used,
  compact,
  onInsert,
  onLocate,
  onDelete,
  onToggleBookmark,
  onOpen,
  onSelect,
}: {
  m: MediaItem;
  used: boolean;
  compact?: boolean;
  onInsert?: (m: MediaItem) => void;
  onLocate?: (m: MediaItem) => void;
  onDelete?: (m: MediaItem) => void;
  /** 북마크 토글(우상단 버튼). 미전달 시 버튼 미노출. */
  onToggleBookmark?: (m: MediaItem) => void;
  /** 컴팩트(사이드 패널) 셀 클릭 — 라이브러리 열기. */
  onOpen?: () => void;
  /** 선택 모드(커버 지정, M19.4) — 전달 시 셀 클릭으로 선택, 본문 액션 비노출. */
  onSelect?: (m: MediaItem) => void;
}) {
  return (
    <div
      className={`lib-cell${used ? " is-used" : ""}${onSelect ? " is-pick" : ""}`}
      title={m.filename}
      onClick={compact ? onOpen : onSelect ? () => onSelect(m) : undefined}
      style={onSelect ? { cursor: "pointer" } : undefined}
    >
      {/* 라이브러리 썸네일 — 사용자 업로드(오리진 변동). next/image 비대상 의도적 img. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={m.variants.thumb || m.url} alt="" />
      {used && !compact && (
        <span className="lib-used-badge">
          <IconCheck />
          사용 중
        </span>
      )}
      {!compact && onToggleBookmark && (
        <button
          type="button"
          className={`lib-bookmark${m.bookmarked ? " on" : ""}`}
          aria-pressed={m.bookmarked}
          aria-label={m.bookmarked ? "북마크 해제" : "북마크"}
          title={m.bookmarked ? "북마크 해제" : "북마크"}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(m);
          }}
        >
          <IconBookmark filled={m.bookmarked} />
        </button>
      )}
      {!compact && (
        <span className="lib-cell-name">
          <b>{m.filename}</b>
          <em>
            {dimOf(m)} · {sizeOf(m)} · {fmtLabel(m)}
          </em>
        </span>
      )}
      {!compact && onSelect && (
        <span className="lib-actions">
          <button
            type="button"
            className="lib-act"
            onClick={(e) => {
              // 셀 onClick 으로의 버블링 차단 — 중복 onSelect(토스트 2회) 방지.
              e.stopPropagation();
              onSelect(m);
            }}
          >
            이 이미지 선택
          </button>
        </span>
      )}
      {!compact && !onSelect && (
        <span className="lib-actions">
          <button type="button" className="lib-act" onClick={() => onInsert?.(m)}>
            이 글에 삽입
          </button>
          {used && (
            <button type="button" className="lib-act" onClick={() => onLocate?.(m)}>
              본문 위치
            </button>
          )}
          <button type="button" className="lib-act danger" onClick={() => onDelete?.(m)}>
            삭제
          </button>
        </span>
      )}
    </div>
  );
}

// ── 컴팩트 그리드(사이드 패널 재사용) ───────────────────────────
export function MediaCompactGrid({
  media,
  onOpen,
}: {
  media: MediaItem[];
  onOpen: () => void;
}) {
  return (
    <div className="lib-grid compact">
      {media.map((m) => (
        // key 는 m.url(본문 스캔에서 중복 제거되어 항상 고유)로 — 라이브러리 미로드·발행 후
        // 살균(data-media-id 제거)된 항목은 id 가 0 으로 폴백되어 key 충돌 → 삭제한 썸네일이
        // 재조정 실패로 잔존하는 버그가 있었다(use-media-library docMedia 도출).
        <MediaCell key={m.url} m={m} used compact onOpen={onOpen} />
      ))}
    </div>
  );
}

// ── 라이브러리 모달 ─────────────────────────────────────────────
export function LibraryModal({
  open,
  onClose,
  lib,
  initialTab,
  onRequestUpload,
  onRequestDelete,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  lib: MediaLibraryState;
  initialTab: "all" | "doc";
  onRequestUpload: () => void;
  onRequestDelete: (m: MediaItem) => void;
  /** 선택 모드(커버 지정, M19.4) — 전달 시 셀 선택 콜백. "이 글에 사용" 탭은 숨김. */
  onSelect?: (m: MediaItem) => void;
}) {
  return open ? (
    <LibraryModalInner
      onClose={onClose}
      lib={lib}
      initialTab={initialTab}
      onRequestUpload={onRequestUpload}
      onRequestDelete={onRequestDelete}
      onSelect={onSelect}
    />
  ) : null;
}

type LibTab = "all" | "doc" | "bookmark";

function LibraryModalInner({
  onClose,
  lib,
  initialTab,
  onRequestUpload,
  onRequestDelete,
  onSelect,
}: {
  onClose: () => void;
  lib: MediaLibraryState;
  initialTab: "all" | "doc";
  onRequestUpload: () => void;
  onRequestDelete: (m: MediaItem) => void;
  onSelect?: (m: MediaItem) => void;
}) {
  // 선택 모드(커버 지정)는 editor 가 없어 docMedia 가 비므로 "이 글에 사용" 탭을 강제 제외.
  const [tab, setTab] = useState<LibTab>(
    onSelect && initialTab === "doc" ? "all" : initialTab,
  );

  const docCount = lib.docMedia.length;
  const { loadBookmarks, reload, query } = lib;
  // 모달 오픈 시 1회 eager 로드:
  //  - reload(): 전체 탭(items)을 서버 최신값으로 재조회. ImagePicker(커버)·BodyEditor(본문)는
  //    각자 독립된 useMediaLibrary 인스턴스라, 한쪽에서 업로드한 미디어가 다른 쪽 items 에는
  //    반영돼 있지 않다(stale). 모달 열 때마다 서버에서 다시 받아 양방향으로 최신 상태를 보장한다.
  //  - loadBookmarks(): 북마크 탭을 한 번도 열지 않아도 bookmarkTotal 을 서버 진실값으로 시작.
  useEffect(() => {
    reload();
    loadBookmarks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally runs once on mount; reload/loadBookmarks identity stable (useCallback)
  // 북마크 탭 진입·검색어 변경 시 0페이지 재조회(서버 ?bookmarked=true).
  // setTimeout(0): 탭/쿼리 급변 디바운스용 — 연속 전환 시 마지막 상태만 fetch.
  useEffect(() => {
    if (tab !== "bookmark") return;
    const timer = setTimeout(() => loadBookmarks(), 0);
    return () => clearTimeout(timer);
  }, [tab, query, loadBookmarks]);

  // 이 글 탭은 본문 등장 순서(docMedia). 북마크 탭은 bookmarkItems. 전체 탭은 목록(최신순) — 검색은 서버 q.
  const list =
    tab === "doc" ? lib.docMedia : tab === "bookmark" ? lib.bookmarkItems : lib.items;
  const tabLoading = tab === "bookmark" ? lib.bookmarkLoading : lib.loading;

  const empty = list.length === 0 && !tabLoading;

  return (
    <Modal
      open
      onClose={onClose}
      title="라이브러리"
      className="lib-modal"
      footer={
        <>
          <span className="lib-foot-info" style={{ marginRight: "auto" }}>
            총 {lib.total}개{docCount ? ` · 이 글에 ${docCount}개 사용` : ""}
          </span>
          <button type="button" className="btn ghost" onClick={onClose}>
            닫기
          </button>
        </>
      }
    >
      <div className="lib-bar">
        <div className="lib-search">
          <IconSearch />
          <input
            placeholder="파일명·대체 텍스트 검색…"
            autoComplete="off"
            spellCheck={false}
            value={lib.query}
            onChange={(e) => lib.setQuery(e.target.value)}
            aria-label="미디어 검색"
          />
        </div>
        <button type="button" className="btn sm primary" onClick={onRequestUpload}>
          <IconUpload />
          업로드
        </button>
      </div>

      <div className="lib-tabs">
        <button
          type="button"
          className={`lib-tab${tab === "all" ? " on" : ""}`}
          onClick={() => setTab("all")}
        >
          전체 <span className="lib-tab-n">{lib.total}</span>
        </button>
        {!onSelect && (
          <button
            type="button"
            className={`lib-tab${tab === "doc" ? " on" : ""}`}
            onClick={() => setTab("doc")}
          >
            이 글에 사용 <span className="lib-tab-n">{docCount}</span>
          </button>
        )}
        <button
          type="button"
          className={`lib-tab${tab === "bookmark" ? " on" : ""}`}
          onClick={() => setTab("bookmark")}
        >
          북마크 <span className="lib-tab-n">{lib.bookmarkTotal}</span>
        </button>
      </div>

      {empty ? (
        <LibraryEmpty
          tab={tab}
          query={lib.query.trim()}
          error={tab === "bookmark" ? lib.bookmarkError : lib.error}
          onUpload={onRequestUpload}
        />
      ) : (
        <>
          <div className="lib-grid">
            {list.map((m) => (
              <MediaCell
                // key 는 m.url — "이 글" 탭(docMedia)의 본문 전용 synthetic 항목은 id 가 0 으로
                // 폴백돼 여러 항목이 key 충돌(삭제 후 잔존)을 일으킨다. url 은 항상 고유.
                key={m.url}
                m={m}
                used={lib.usedUrls.has(m.url)}
                onInsert={lib.insert}
                onLocate={(x) => {
                  onClose();
                  setTimeout(() => lib.locate(x.url), 180);
                }}
                onDelete={onRequestDelete}
                // id===0 은 items에 없는 본문 전용 synthetic 항목 — bookmarked 상태 미상이므로 버튼 미노출.
                onToggleBookmark={m.id !== 0 ? lib.toggleBookmark : undefined}
                onSelect={onSelect}
              />
            ))}
          </div>
          {tab === "all" && lib.hasMore && (
            <button
              type="button"
              className="btn block lib-more"
              onClick={lib.loadMore}
              disabled={lib.loading}
            >
              {lib.loading ? "불러오는 중…" : `더 보기 (${lib.total - lib.items.length}개 남음)`}
            </button>
          )}
          {tab === "bookmark" && lib.bookmarkHasMore && (
            <button
              type="button"
              className="btn block lib-more"
              onClick={lib.loadMoreBookmarks}
              disabled={lib.bookmarkLoading}
            >
              {lib.bookmarkLoading
                ? "불러오는 중…"
                : `더 보기 (${lib.bookmarkTotal - lib.bookmarkItems.length}개 남음)`}
            </button>
          )}
        </>
      )}
    </Modal>
  );
}

function LibraryEmpty({
  tab,
  query,
  error,
  onUpload,
}: {
  tab: LibTab;
  query: string;
  error: string | null;
  onUpload: () => void;
}) {
  if (error) {
    return (
      <div className="lib-empty">
        <div className="le-ico">
          <IconWarning />
        </div>
        <div className="le-ttl">불러오지 못했습니다</div>
        <div className="le-sub">{error}</div>
      </div>
    );
  }
  if (query) {
    return (
      <div className="lib-empty">
        <div className="le-ico">
          <IconSearch />
        </div>
        <div className="le-ttl">검색 결과가 없습니다</div>
        <div className="le-sub">‘{query}’와 일치하는 이미지가 없습니다.</div>
      </div>
    );
  }
  if (tab === "doc") {
    return (
      <div className="lib-empty">
        <div className="le-ico">
          <IconImage />
        </div>
        <div className="le-ttl">이 글에 사용된 이미지가 없습니다</div>
        <div className="le-sub">‘전체’ 탭에서 이미지를 골라 본문에 삽입하세요.</div>
      </div>
    );
  }
  if (tab === "bookmark") {
    return (
      <div className="lib-empty">
        <div className="le-ico">
          <IconBookmark />
        </div>
        <div className="le-ttl">북마크한 이미지가 없습니다</div>
        <div className="le-sub">자주 쓰는 이미지의 우상단 북마크 버튼을 눌러 즐겨찾기하세요.</div>
      </div>
    );
  }
  return (
    <div className="lib-empty">
      <div className="le-ico">
        <IconImage />
      </div>
      <div className="le-ttl">아직 업로드한 이미지가 없습니다</div>
      <div className="le-sub" style={{ marginBottom: 16 }}>
        첫 이미지를 업로드해 라이브러리를 시작하세요.
      </div>
      <button type="button" className="btn sm primary" onClick={onUpload}>
        <IconUpload />
        이미지 업로드
      </button>
    </div>
  );
}

// ── 업로드 모달 ─────────────────────────────────────────────────
const FORMAT_OPTIONS: { value: ImageFormat; label: string }[] = [
  { value: "auto", label: "자동" },
  { value: "webp", label: "WebP" },
  { value: "avif", label: "AVIF" },
  { value: "original", label: "원본 유지" },
];

export function MediaUploadModal({
  open,
  onClose,
  accept,
  onUpload,
}: {
  open: boolean;
  onClose: () => void;
  accept: string;
  /** 업로드 실행 — 성공 시 true(모달 닫힘). */
  onUpload: (input: MediaUploadInput) => Promise<boolean>;
}) {
  return open ? (
    <MediaUploadForm onClose={onClose} accept={accept} onUpload={onUpload} />
  ) : null;
}

function MediaUploadForm({
  onClose,
  accept,
  onUpload,
}: {
  onClose: () => void;
  accept: string;
  onUpload: (input: MediaUploadInput) => Promise<boolean>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [filename, setFilename] = useState("");
  const [format, setFormat] = useState<ImageFormat>("auto");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = (f: File | null | undefined) => {
    if (f) setFile(f);
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    const ok = await onUpload({ file, alt: alt.trim(), filename: filename.trim(), format });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="이미지 업로드"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            취소
          </button>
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
      {busy ? (
        <div className="dz-uploading" style={{ marginBottom: 16 }}>
          <div className="dzu-name">
            {(file && (file.name.length > 22 ? `${file.name.slice(0, 22)}…` : file.name)) ?? "업로드 중"}{" "}
            업로드 중…
          </div>
          <div className="dz-progress">
            <i className="dz-progress-indeterminate" />
          </div>
        </div>
      ) : (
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
          <div className="dz-ico">
            <IconUpload />
          </div>
          <div className="dz-main">{file ? file.name : "파일을 끌어다 놓거나 클릭해 선택"}</div>
          <div className="dz-sub">JPG · PNG · WebP · AVIF · 최대 10MB</div>
        </div>
      )}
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
          disabled={busy}
        />
        <p className="hint">검색·접근성을 위해 이미지 내용을 한 줄로 설명하세요.</p>
      </div>

      <div className="field">
        <label className="label">파일명 <span className="faint" style={{ fontWeight: 500 }}>(선택)</span></label>
        <input
          className="input"
          placeholder="예: ioniq9-front"
          value={filename}
          onChange={(e) => setFilename(e.target.value)}
          disabled={busy}
        />
        <p className="hint">비우면 첨부 파일 이름을 사용합니다.</p>
      </div>

      <div className="field">
        <label className="label">
          저장 포맷 <span className="faint" style={{ fontWeight: 500 }}>(개별 override)</span>
        </label>
        <div className="seg-full">
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={format === opt.value ? "on" : ""}
              onClick={() => setFormat(opt.value)}
              disabled={busy}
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

// ── 삭제 확인 모달 ──────────────────────────────────────────────
export function MediaDeleteModal({
  target,
  usedHere,
  onClose,
  onConfirm,
}: {
  /** 삭제 대상(null 이면 닫힘). */
  target: MediaItem | null;
  /** 현재 글 본문에서도 사용 중인지(경고 노출). */
  usedHere: boolean;
  onClose: () => void;
  onConfirm: (m: MediaItem) => void;
}) {
  if (!target) return null;
  return (
    <Modal
      open
      onClose={onClose}
      title="이미지 삭제"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn danger-solid"
            onClick={() => onConfirm(target)}
          >
            삭제
          </button>
        </>
      }
    >
      <div className="flex gap-12" style={{ alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: "0 0 6px", fontWeight: 700, wordBreak: "break-all" }}>
            {target.filename}
          </p>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: 13 }}>
            이 이미지를 라이브러리에서 영구 삭제합니다. 되돌릴 수 없습니다.
          </p>
        </div>
      </div>
      {usedHere && (
        <div className="alert warn" style={{ margin: "14px 0 0" }}>
          <IconWarning />
          이 글 본문에서도 함께 제거됩니다.
        </div>
      )}
    </Modal>
  );
}
