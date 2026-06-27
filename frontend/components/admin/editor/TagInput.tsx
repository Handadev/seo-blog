/*
 * 태그 입력 (M6 — T6.20, 레퍼런스 .tag-input / .tag-ac combobox). Enter 로 pill 추가, ✕ 로 제거.
 * 즉석 생성 — 입력값을 그대로 tagNames 로 전송(PostWriteRequest.tagNames, 백엔드가 신규 생성).
 * 중복·빈 값은 무시. Backspace(빈 입력)로 마지막 pill 제거.
 *
 * 자동완성(M+): 기존 태그를 드롭다운으로 제안(useTagSuggestions = 전체 1회 캐시 + 클라 필터).
 * 데이터는 listTags() 캐시(레퍼런스 POOL 은 목업) — count = AdminTag.postCount.
 *
 * 드롭다운은 fixed 포털(.tag-ac)로 렌더 — 발행 설정 .panel{overflow:hidden} 클리핑을 피한다.
 * 포털 루트에 .admin-root 래퍼를 둬 스코프드 CSS 변수(--accent-strong 등)·테마를 적용한다
 * (RowMenu 교훈: .admin-root 밖 포털은 스코프드 CSS 미적용).
 *
 * 동작 정책(사용자 명시 결정):
 * - active 는 항상 -1 로 시작(자동 하이라이트 금지). ↓ 를 눌러야 하이라이트 — 빈 입력에서
 *   무심코 Enter 시 첫 인기태그 오삽입 방지.
 * - Enter: 열림 + active>=0 이면 해당 행 선택(태그/create), 그 외엔 draft 즉석 생성. 쉼표는 항상 생성.
 * - hover 는 onMouseMove(≠onMouseEnter) — 리스트 재배치 시 mouseenter 자동 발화 오삽입 방지(b249ee3).
 */
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTagSuggestions, type TagSuggestion } from "./use-tag-suggestions";

/** 드롭다운 행 모델 — 기존 태그 후보 또는 "새 태그 추가". */
type Row =
  | { kind: "tag"; sug: TagSuggestion }
  | { kind: "create"; name: string };

/** 입력어와 일치하는 부분을 <mark> 로 강조(XSS 없게 React 노드 분할). */
function highlight(name: string, q: string) {
  if (!q) return name;
  const i = name.toLowerCase().indexOf(q);
  if (i < 0) return name;
  return (
    <>
      {name.slice(0, i)}
      <mark>{name.slice(i, i + q.length)}</mark>
      {name.slice(i + q.length)}
    </>
  );
}

export function TagInput({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  // 하이라이트된 행 인덱스. -1 = 없음(Enter 시 draft 로 즉석 생성).
  const [active, setActive] = useState(-1);
  // 포털 드롭다운 위치(fixed) + 다크/라이트 테마.
  const [pos, setPos] = useState({ left: 0, top: 0, width: 0 });
  const [theme, setTheme] = useState("light");

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const acRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const { items, hasExact } = useTagSuggestions(draft, tags);

  // create 행: 입력어가 있고 정확 일치(기존 태그·이미 추가)가 없을 때만.
  const q = draft.trim().replace(/^#+/, "").trim();
  const showCreate = q.length > 0 && !hasExact;
  const rows: Row[] = [
    ...items.map((sug): Row => ({ kind: "tag", sug })),
    ...(showCreate ? [{ kind: "create" as const, name: q }] : []),
  ];
  const showList = open && rows.length > 0;
  const qLower = q.toLowerCase();

  const add = (raw: string) => {
    const name = raw.trim().replace(/^#+/, "");
    if (!name) return;
    if (tags.some((t) => t.toLowerCase() === name.toLowerCase())) {
      setDraft("");
      setActive(-1);
      return;
    }
    onChange([...tags, name]);
    setDraft("");
    setActive(-1);
  };

  const remove = (i: number) => onChange(tags.filter((_, idx) => idx !== i));

  // 행 선택 후 입력란 포커스 유지·드롭다운 갱신.
  const choose = (row: Row) => {
    add(row.kind === "create" ? row.name : row.sug.name);
    inputRef.current?.focus();
  };

  // 열기 — 현재 admin 테마를 읽어 포털 래퍼에 복제(다크/라이트 정합).
  const openList = useCallback(() => {
    setTheme(
      document
        .querySelector(".admin-root")
        ?.getAttribute("data-admin-theme") ?? "light",
    );
    setOpen(true);
  }, []);

  // fixed 위치 계산 — 기본 입력란 아래, 화면 하단 부족하면 위로 뒤집기(레퍼런스 position()).
  const reposition = useCallback(() => {
    const box = boxRef.current;
    const ac = acRef.current;
    if (!box || !ac) return;
    const r = box.getBoundingClientRect();
    const ph = ac.offsetHeight;
    let top = r.bottom + 6;
    if (top + ph > window.innerHeight - 12) {
      top = Math.max(12, r.top - ph - 6);
    }
    setPos({ left: r.left, top, width: r.width });
  }, []);

  // 드롭다운 렌더 직후(페인트 전) 위치 측정 — 내용/열림 상태 변할 때마다.
  useLayoutEffect(() => {
    if (showList) reposition();
  }, [showList, rows.length, draft, reposition]);

  // 열려 있는 동안 resize·scroll(capture) 재계산.
  useEffect(() => {
    if (!showList) return;
    const onScroll = () => reposition();
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [showList, reposition]);

  // 외부 클릭 시 닫기(포털은 box 밖이므로 ac 도 함께 검사).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (boxRef.current?.contains(t) || acRef.current?.contains(t)) return;
      setOpen(false);
      setActive(-1);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div
      className="tag-input"
      ref={boxRef}
      // 패딩 영역 클릭 시 입력란 포커스(레퍼런스 box mousedown).
      onMouseDown={(e) => {
        if (e.target === boxRef.current) {
          e.preventDefault();
          inputRef.current?.focus();
        }
      }}
    >
      {tags.map((tag, i) => (
        <span className="tag-pill" key={`${tag}-${i}`}>
          #{tag}
          <span
            className="x"
            role="button"
            aria-label={`${tag} 제거`}
            onClick={() => remove(i)}
          >
            ✕
          </span>
        </span>
      ))}
      <input
        ref={inputRef}
        placeholder="태그 입력…"
        value={draft}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && active >= 0 ? `${listId}-opt-${active}` : undefined
        }
        onChange={(e) => {
          setDraft(e.target.value);
          openList();
          setActive(-1); // 입력 바뀌면 하이라이트 리셋(Enter=즉석 생성 기본)
        }}
        onFocus={openList}
        onKeyDown={(e) => {
          // 한글 등 IME 조합 중에는 Enter/쉼표/방향키를 무시 — 조합 중 마지막 음절이
          // 별도 태그로 중복 커밋되거나 조합이 깨지는 것을 방지(예: "경제"→[경제][제]).
          if (e.nativeEvent.isComposing) return;

          if (e.key === "ArrowDown") {
            // Esc 로 닫힌 뒤에도 ArrowDown 으로 재오픈.
            if (!open && rows.length > 0) {
              e.preventDefault();
              openList();
              setActive(0);
            } else if (showList) {
              e.preventDefault();
              setActive((i) => (i + 1) % rows.length); // 순환(-1 → 0)
            }
          } else if (e.key === "ArrowUp") {
            if (!showList) return;
            e.preventDefault();
            setActive((i) => (i <= 0 ? rows.length - 1 : i - 1)); // 순환
          } else if (e.key === "Enter" || e.key === "Tab") {
            // 하이라이트된 행이 있으면 그 행을 선택. 없으면 draft 로 즉석 생성.
            if (showList && active >= 0) {
              e.preventDefault();
              // stale 인덱스 방어 — rows 길이가 줄었을 때 undefined 크래시 차단.
              const sel = rows[active];
              if (sel) choose(sel);
            } else if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            }
            // Tab + 하이라이트 없음 = 기본 포커스 이동(막지 않음).
          } else if (e.key === ",") {
            // 쉼표는 기존대로 항상 draft 로 즉석 생성.
            e.preventDefault();
            add(draft);
          } else if (e.key === "Escape") {
            if (showList) {
              e.preventDefault();
              setOpen(false);
              setActive(-1);
            }
          } else if (e.key === "Backspace" && draft === "" && tags.length > 0) {
            remove(tags.length - 1);
          }
        }}
        onBlur={() => {
          // 행 클릭(onMouseDown)이 blur 보다 먼저 처리되도록, 여기선 닫기만.
          setOpen(false);
          setActive(-1);
          if (draft) add(draft);
        }}
      />
      {showList &&
        typeof document !== "undefined" &&
        createPortal(
          // .admin-root 래퍼로 스코프드 CSS·CSS 변수·테마를 포털 subtree 에 적용.
          // .tag-ac 가 position:fixed 라 래퍼 자체는 레이아웃 박스를 만들지 않는다.
          <div className="admin-root" data-admin-theme={theme}>
            <div
              ref={acRef}
              className="tag-ac open"
              id={listId}
              role="listbox"
              aria-label="태그 추천"
              style={{ left: pos.left, top: pos.top, width: pos.width }}
              onMouseLeave={() => setActive(-1)}
            >
              <div className="tag-ac-list">
                {rows.map((row, i) => {
                  const on = i === active;
                  const optId = `${listId}-opt-${i}`;
                  if (row.kind === "create") {
                    return (
                      <button
                        key="__create"
                        type="button"
                        id={optId}
                        role="option"
                        aria-selected={on}
                        className={`tag-ac-row create${on ? " active" : ""}`}
                        onMouseMove={() => {
                          if (active !== i) setActive(i);
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          choose(row);
                        }}
                      >
                        <span className="tag-ac-ico">
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                          >
                            <path d="M12 5v14M5 12h14" />
                          </svg>
                        </span>
                        <span className="tag-ac-name">
                          ‘<b>{row.name}</b>’ 새 태그 추가
                        </span>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={row.sug.slug}
                      type="button"
                      id={optId}
                      role="option"
                      aria-selected={on}
                      className={`tag-ac-row${on ? " active" : ""}`}
                      onMouseMove={() => {
                        if (active !== i) setActive(i);
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        choose(row);
                      }}
                    >
                      <span className="tag-ac-hash">#</span>
                      <span className="tag-ac-name">
                        {highlight(row.sug.name, qLower)}
                      </span>
                      <span className="tag-ac-count">
                        글 {row.sug.postCount.toLocaleString("ko-KR")}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="tag-ac-foot">
                <span>
                  <kbd>↑</kbd>
                  <kbd>↓</kbd> 이동
                </span>
                <span>
                  <kbd>↵</kbd> 추가
                </span>
                <span>
                  <kbd>esc</kbd> 닫기
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
