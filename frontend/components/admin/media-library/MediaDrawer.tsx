/*
 * 미디어 상세 드로어 (M24.4 — media-library.html .ml-drawer).
 *
 * 카드 클릭 → 우측 슬라이드 드로어. 미리보기·메타칩(포맷/치수/용량/날짜)·alt 인풋(onChange
 * 디바운스 → updateAlt PATCH·성공 토스트)·URL readonly+복사·다운로드·삭제(409 가드)·북마크 토글.
 *
 * 스코프 제외(결정 로그 2026-06-25): '사용 중/미사용' 배지·'사용 중인 글' 섹션은 넣지 않는다.
 *
 * 드로어는 .admin-root 내부 inline 렌더(포털 아님)라 스코프드 CSS 가 적용된다. .ml-drawer/
 * .ml-drawer-ov 자체는 position:fixed 라 부모 위치와 무관하게 화면 우측에 고정된다.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { mediaApi, AdminApiError } from "@/lib/admin";
import type { MediaItem } from "@/lib/admin";
import { useToast } from "@/components/admin";
import {
  IconClose,
  IconCopy,
  IconDownload,
  IconTrash,
  IconBookmark,
} from "@/components/admin/icons";

const ALT_DEBOUNCE_MS = 1000;

function dimOf(m: MediaItem): string {
  return m.width && m.height ? `${m.width}×${m.height}` : "—";
}
function sizeOf(m: MediaItem): string {
  const mb = m.sizeBytes / (1024 * 1024);
  if (mb >= 0.1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(m.sizeBytes / 1024))} KB`;
}
function fmtLabel(m: MediaItem): string {
  return m.format === "original" ? "원본" : m.format ? m.format.toUpperCase() : "—";
}
function dateOf(m: MediaItem): string {
  if (!m.createdAt) return "—";
  const d = new Date(m.createdAt);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export function MediaDrawer({
  item,
  onClose,
  onAltSaved,
  onToggleBookmark,
  onDeleted,
}: {
  /** 상세 대상(null 이면 닫힘). */
  item: MediaItem | null;
  onClose: () => void;
  /** alt 저장 성공 시 부모 목록 동기화. */
  onAltSaved: (id: number, alt: string) => void;
  /** 북마크 토글(낙관적, 부모에서 처리). */
  onToggleBookmark: (m: MediaItem) => void;
  /** 삭제 성공 시 부모 목록에서 제거 + 드로어 닫기. */
  onDeleted: (id: number) => void;
}) {
  const { toast } = useToast();
  const [alt, setAlt] = useState("");
  const [deleting, setDeleting] = useState(false);
  const altTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 대상 변경 시 alt 인풋을 렌더 단계에서 동기화(effect 대신 — set-state-in-effect 회피).
  // 인풋이 SSOT 라 같은 대상에선 사용자 입력을 덮어쓰지 않는다.
  const itemId = item?.id ?? null;
  const prevIdRef = useRef<number | null>(null);
  if (itemId !== prevIdRef.current) {
    prevIdRef.current = itemId;
    setAlt(item?.alt ?? "");
  }

  // 언마운트 시 디바운스 타이머 정리.
  useEffect(() => {
    return () => {
      if (altTimer.current) clearTimeout(altTimer.current);
    };
  }, []);

  // Esc 로 닫기(item 있을 때만).
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  const open = item != null;

  const onAltChange = (value: string) => {
    setAlt(value);
    if (!item) return;
    if (altTimer.current) clearTimeout(altTimer.current);
    const id = item.id;
    altTimer.current = setTimeout(async () => {
      try {
        const res = await mediaApi.updateAlt(id, value.trim());
        onAltSaved(res.id, res.alt);
        toast("대체 텍스트 저장됨");
      } catch (err) {
        const msg = err instanceof AdminApiError ? err.message : "대체 텍스트 저장에 실패했습니다";
        toast(msg, "err");
      }
    }, ALT_DEBOUNCE_MS);
  };

  const copyUrl = async () => {
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.url);
      toast("URL 복사됨");
    } catch {
      toast("URL 복사에 실패했습니다", "err");
    }
  };

  const remove = async () => {
    if (!item || deleting) return;
    setDeleting(true);
    try {
      await mediaApi.deleteMedia(item.id);
      toast(`“${item.filename}” 삭제됨`, "err");
      onDeleted(item.id);
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 409) {
        toast("다른 글에서 참조 중이라 삭제할 수 없습니다", "err");
      } else {
        const msg = err instanceof AdminApiError ? err.message : "삭제에 실패했습니다";
        toast(msg, "err");
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div
        className={`ml-drawer-ov${open ? " open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`ml-drawer${open ? " open" : ""}`} aria-hidden={!open}>
        {item && (
          <>
            <div className="ml-dr-head">
              <h3 title={item.filename}>{item.filename}</h3>
              <button
                type="button"
                className="icon-btn sm bare"
                aria-label="닫기"
                onClick={onClose}
              >
                <IconClose />
              </button>
            </div>

            <div className="ml-dr-body">
              <div className="ml-dr-preview">
                {/* 사용자 업로드 이미지(오리진 변동) — next/image 비대상 의도적 img. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.variants.body || item.url} alt={item.alt || ""} />
              </div>

              <div className="ml-dr-chips">
                <span className="ml-dr-chip">{fmtLabel(item)}</span>
                <span className="ml-dr-chip">{dimOf(item)}</span>
                <span className="ml-dr-chip">{sizeOf(item)}</span>
                <span className="ml-dr-chip">{dateOf(item)}</span>
              </div>

              <div className="ml-dr-sec">
                <label htmlFor="ml-dr-alt">대체 텍스트 (alt)</label>
                <input
                  id="ml-dr-alt"
                  className="input"
                  placeholder="이미지를 설명하는 문구"
                  value={alt}
                  onChange={(e) => onAltChange(e.target.value)}
                />
              </div>

              <div className="ml-dr-sec">
                <label htmlFor="ml-dr-url">파일 URL</label>
                <div className="ml-url-row">
                  <input id="ml-dr-url" className="input" value={item.url} readOnly />
                  <button type="button" className="btn sm" onClick={copyUrl}>
                    <IconCopy />
                    복사
                  </button>
                </div>
              </div>

              <div className="ml-dr-sec">
                <label>즐겨찾기</label>
                <button
                  type="button"
                  className={`btn sm${item.bookmarked ? " primary" : ""}`}
                  onClick={() => onToggleBookmark(item)}
                  aria-pressed={item.bookmarked}
                >
                  <IconBookmark filled={item.bookmarked} />
                  {item.bookmarked ? "북마크됨" : "북마크"}
                </button>
              </div>
            </div>

            <div className="ml-dr-foot">
              <a className="btn" href={item.url} download={item.filename}>
                <IconDownload />
                다운로드
              </a>
              <button
                type="button"
                className="btn danger-solid"
                onClick={remove}
                disabled={deleting}
              >
                <IconTrash />
                {deleting ? "삭제 중…" : "삭제"}
              </button>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
