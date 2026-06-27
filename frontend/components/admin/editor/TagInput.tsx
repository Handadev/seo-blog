/*
 * 태그 입력 (M6 — T6.20, 레퍼런스 .tag-input). Enter 로 pill 추가, ✕ 로 제거.
 * 즉석 생성 — 입력값을 그대로 tagNames 로 전송(PostWriteRequest.tagNames, 백엔드가 신규 생성).
 * 중복·빈 값은 무시. Backspace(빈 입력)로 마지막 pill 제거.
 *
 * 자동완성(M+): 기존 태그를 드롭다운으로 제안(useTagSuggestions = 전체 1회 캐시 + 클라 필터).
 * Enter 분기 — 하이라이트된 후보가 있으면 그 후보를 선택, 없으면 draft 로 즉석 생성.
 * 포털 없이 .tag-input 내부에 렌더해 .admin-root 스코프드 CSS 안에 둔다(RowMenu 교훈).
 */
"use client";

import { useId, useRef, useState } from "react";
import { useTagSuggestions } from "./use-tag-suggestions";

export function TagInput({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  // 하이라이트된 후보 인덱스. -1 = 없음(Enter 시 draft 로 즉석 생성).
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const suggestions = useTagSuggestions(draft, tags);
  const showList = open && suggestions.length > 0;

  const add = (raw: string) => {
    const name = raw.trim().replace(/^#/, "");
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

  // 후보 선택 후 입력란 포커스 유지·드롭다운 갱신.
  const selectSuggestion = (name: string) => {
    add(name);
    inputRef.current?.focus();
  };

  return (
    <div className="tag-input">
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
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && active >= 0 ? `${listId}-opt-${active}` : undefined
        }
        onChange={(e) => {
          setDraft(e.target.value);
          setOpen(true);
          setActive(-1); // 입력 바뀌면 하이라이트 리셋(Enter=즉석 생성 기본)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          // 한글 등 IME 조합 중에는 Enter/쉼표/방향키를 무시 — 조합 중 마지막 음절이
          // 별도 태그로 중복 커밋되거나 조합이 깨지는 것을 방지(예: "경제"→[경제][제]).
          if (e.nativeEvent.isComposing) return;

          if (e.key === "ArrowDown") {
            // Esc 로 닫힌 뒤에도 ArrowDown 으로 재오픈.
            if (!open && suggestions.length > 0) {
              e.preventDefault();
              setOpen(true);
              setActive(0);
            } else if (showList) {
              e.preventDefault();
              setActive((i) => (i + 1) % suggestions.length); // 순환
            }
          } else if (e.key === "ArrowUp") {
            if (!showList) return;
            e.preventDefault();
            setActive((i) =>
              i <= 0 ? suggestions.length - 1 : i - 1,
            ); // 순환
          } else if (e.key === "Enter" || e.key === "Tab") {
            // 하이라이트된 후보가 있으면 그 후보를 선택. 없으면 draft 로 즉석 생성.
            if (showList && active >= 0) {
              e.preventDefault();
              // stale 인덱스 방어 — suggestions 길이가 줄었을 때 undefined.name 크래시 차단.
              const sel = suggestions[active];
              if (sel) selectSuggestion(sel.name);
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
          // 항목 클릭(onMouseDown)이 blur 보다 먼저 처리되도록, 여기선 닫기만.
          setOpen(false);
          setActive(-1);
          if (draft) add(draft);
        }}
      />
      {showList && (
        <ul className="tag-suggest" id={listId} role="listbox" onMouseLeave={() => setActive(-1)}>
          {suggestions.map((s, i) => (
            <li
              key={s.slug}
              id={`${listId}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className={`tag-suggest-item${i === active ? " active" : ""}`}
              // onMouseMove(≠onMouseEnter): 실제 마우스 이동 시에만 하이라이트.
              // 태그 추가로 리스트가 정지 커서 아래에서 재마운트될 때 mouseenter 가
              // 자동 발화해 첫 항목이 하이라이트→다음 Enter 로 오삽입되는 것을 막는다.
              onMouseMove={() => {
                if (active !== i) setActive(i);
              }}
              // blur 전에 선택을 확정하려고 onMouseDown 사용(기본 포커스 이동 방지).
              onMouseDown={(e) => {
                e.preventDefault();
                selectSuggestion(s.name);
              }}
            >
              <span className="tag-suggest-name">#{s.name}</span>
              <span className="tag-suggest-count">{s.postCount}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
