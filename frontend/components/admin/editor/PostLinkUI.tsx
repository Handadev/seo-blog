/*
 * 내부 글 링크 UI (M10 — reference admin/editor.html ①②).
 *
 *  - PostSearchModal : 툴바 "내 글" 버튼이 여는 검색 모달. 발행 글을 q 로 검색(디바운스),
 *                      ↑↓ 이동·↵ 삽입·Esc 닫기·마우스 호버/클릭. 선택 시 onPick(post).
 *  - PostLinkPopup   : 본문 `[[` 트리거가 띄우는 캐럿 위치 팝업. suggestion 생명주기
 *                      (clientRect 로 위치, 키 핸들링)를 받아 같은 검색 결과를 렌더한다.
 *
 * 두 UI 모두 usePostSearch 로 같은 발행 글 검색을 쓰고, 카테고리 색은 category.color(X-2)
 * 를 인라인 CSS 변수로 주입한다(프로젝트 칩 색 규약과 동형).
 */
"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Modal } from "@/components/admin";
import type { AdminPostSummary } from "@/lib/admin";
import { fmtDate, fmtNum } from "@/components/admin/dashboard/format";
import { usePostSearch } from "./use-post-search";

/** 카테고리 색을 CSS 변수로 주입(칩·점·썸네일 공용). */
type TintStyle = CSSProperties & { "--tint"?: string };

function tint(color: string): TintStyle {
  return { "--tint": color };
}

const LinkIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
  </svg>
);

// ── ① 툴바 검색 모달 ───────────────────────────────────────────
export function PostSearchModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (post: AdminPostSummary) => void;
}) {
  return open ? <PostSearchModalInner onClose={onClose} onPick={onPick} /> : null;
}

function PostSearchModalInner({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (post: AdminPostSummary) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const { items, loading, error } = usePostSearch(query, true);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // 결과가 바뀌면 활성 인덱스를 첫 행으로.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActive(0);
  }, [items]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 활성 행을 보이게 스크롤.
  useEffect(() => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>(".ps-row");
    rows?.[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = useCallback(
    (i: number) => {
      const post = items[i];
      if (post) onPick(post);
    },
    [items, onPick],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (items.length ? (a + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (items.length ? (a - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(active);
    }
  };

  return (
    <Modal open onClose={onClose} title="내 글 삽입" wide>
      <div className="ps-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
        <input
          ref={inputRef}
          className="ps-input"
          placeholder="발행한 글 제목·카테고리 검색…"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="발행 글 검색"
        />
      </div>
      <div className="ps-hint-row">
        <span className="faint">최근 발행 순</span>
        <span className="faint ps-kbd-hint">
          <kbd>↑</kbd>
          <kbd>↓</kbd> 이동 · <kbd>↵</kbd> 삽입 · <kbd>Esc</kbd> 닫기
        </span>
      </div>
      <div className="ps-list" ref={listRef}>
        {loading && items.length === 0 ? (
          <div className="ps-empty">검색 중…</div>
        ) : error ? (
          <div className="ps-empty">{error}</div>
        ) : items.length === 0 ? (
          <div className="ps-empty">검색 결과가 없습니다</div>
        ) : (
          items.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={`ps-row${i === active ? " active" : ""}`}
              onClick={() => pick(i)}
              onMouseMove={() => i !== active && setActive(i)}
            >
              <span className="ps-thumb" style={tint(p.category.color)}>
                <LinkIcon />
              </span>
              <span className="ps-main">
                <span className="ps-title">{p.title}</span>
                <span className="ps-meta">
                  <span className="chip" style={tint(p.category.color)}>
                    <span className="dot" />
                    {p.category.name}
                  </span>
                  <span className="faint">
                    {fmtDate(p.publishedAt ?? p.updatedAt)} · 조회 {fmtNum(p.viewCount)}
                  </span>
                </span>
              </span>
              <span className="ps-url mono">/posts/{p.slug}</span>
              <span className="ps-go">삽입 ↵</span>
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}

// ── ② [[ 인라인 팝업 ──────────────────────────────────────────
export interface PostLinkPopupState {
  query: string;
  /** suggestion 이 준 캐럿 rect getter. */
  clientRect: (() => DOMRect | null) | null | undefined;
  /** 선택 콜백(suggestion command 로 연결). */
  onCommand: (post: { slug: string; title: string }) => void;
}

/**
 * `[[` 팝업 — open 일 때만 렌더. active 인덱스·키 핸들링은 ref 로 부모(BodyEditor)에 노출해
 * suggestion onKeyDown 이 호출할 수 있게 한다.
 */
export function PostLinkPopup({
  state,
  keyHandlerRef,
}: {
  state: PostLinkPopupState | null;
  /** suggestion onKeyDown 이 호출할 키 핸들러를 등록받는 ref. */
  keyHandlerRef: React.MutableRefObject<((e: KeyboardEvent) => boolean) | null>;
}) {
  // state 가 null 이면 Inner 가 언마운트되고, Inner 의 effect cleanup 이
  // keyHandlerRef 를 비운다(렌더 중 ref 직접 쓰지 않음).
  if (!state) return null;
  return (
    <PostLinkPopupInner
      key="pi-pop"
      state={state}
      keyHandlerRef={keyHandlerRef}
    />
  );
}

function PostLinkPopupInner({
  state,
  keyHandlerRef,
}: {
  state: PostLinkPopupState;
  keyHandlerRef: React.MutableRefObject<((e: KeyboardEvent) => boolean) | null>;
}) {
  const { query, clientRect, onCommand } = state;
  const { items } = usePostSearch(query, true);
  const [active, setActive] = useState(0);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });

  // 결과가 바뀌면 활성 인덱스를 첫 행으로.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActive(0);
  }, [items]);

  const choose = useCallback(
    (i: number) => {
      const p = items[i];
      if (p) onCommand({ slug: p.slug, title: p.title });
    },
    [items, onCommand],
  );

  // suggestion onKeyDown → 이 핸들러로 ↑↓↵Tab Esc 처리.
  useEffect(() => {
    keyHandlerRef.current = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        setActive((a) => (items.length ? (a + 1) % items.length : 0));
        return true;
      }
      if (e.key === "ArrowUp") {
        setActive((a) => (items.length ? (a - 1 + items.length) % items.length : 0));
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        choose(active);
        return true;
      }
      return false;
    };
    return () => {
      keyHandlerRef.current = null;
    };
  }, [items, active, choose, keyHandlerRef]);

  // 캐럿 위치 기준으로 팝업 좌표 계산(레퍼런스 piPosition 동형 — 화면 밖이면 위로 뒤집기).
  useLayoutEffect(() => {
    const rect = clientRect?.();
    const pop = popRef.current;
    if (!rect || !pop) return;
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    let left = rect.left;
    let top = rect.bottom + 6;
    if (left + pw > window.innerWidth - 12) left = window.innerWidth - 12 - pw;
    if (top + ph > window.innerHeight - 12) top = rect.top - ph - 6;
    setPos({ left: Math.max(12, left), top: Math.max(12, top) });
  }, [clientRect, items, query]);

  return (
    <div
      ref={popRef}
      className="pi-pop open"
      style={{ left: pos.left, top: pos.top }}
      // 마우스다운으로 에디터 포커스/선택이 깨지지 않게.
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="pi-pop-head">
        <b>[[</b> 내 글 연결 — 제목을 입력해 검색
      </div>
      <div className="pi-pop-list">
        {items.length === 0 ? (
          <div className="pi-empty">결과 없음 — 다른 키워드를 입력하거나 Esc로 닫기</div>
        ) : (
          items.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={`pi-row${i === active ? " active" : ""}`}
              onClick={() => choose(i)}
              onMouseMove={() => i !== active && setActive(i)}
            >
              <span className="pi-dot" style={tint(p.category.color)} />
              <span className="pi-title">{p.title}</span>
              <span className="pi-cat faint">{p.category.name}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
