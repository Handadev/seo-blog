"use client";
/*
 * 헤더 펼침형 검색 (레퍼런스 app.js wireSearch 이식).
 *
 * 토글 버튼: 닫힘이면 펼치고 input 포커스 / 펼침+값있음이면 submit / 펼침+빈값이면 닫음.
 * Escape·외부 클릭 시 닫음. open 클래스가 .header-search 에 붙고 .site-header 에 search-open 토글
 * (globals.css 가 폭 애니메이션·모바일 오버레이·main-nav 숨김 처리).
 * GET 폼이라 submit 시 /search?q=... 로 이동(검색 결과는 M5, 라우트만 가리킨다).
 */
import { useEffect, useRef, useState } from "react";
import { SearchIcon } from "@/components/public/icons";
import { SEARCH_PLACEHOLDER } from "@/lib/site-constants";

export function HeaderSearch() {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // .site-header 에 search-open 토글(main-nav 숨김 — globals.css).
  useEffect(() => {
    const header = formRef.current?.closest(".site-header");
    if (!header) return;
    header.classList.toggle("search-open", open);
    return () => header.classList.remove("search-open");
  }, [open]);

  // 외부 클릭 시 닫기.
  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (formRef.current && !formRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [open]);

  function onToggle() {
    if (!open) {
      setOpen(true);
      setTimeout(() => inputRef.current?.focus(), 70);
    } else if (inputRef.current?.value.trim()) {
      formRef.current?.submit();
    } else {
      setOpen(false);
    }
  }

  return (
    <form
      ref={formRef}
      className={`header-search${open ? " open" : ""}`}
      role="search"
      action="/search"
      method="get"
    >
      <input
        ref={inputRef}
        className="hs-input"
        type="search"
        name="q"
        placeholder={SEARCH_PLACEHOLDER}
        aria-label="검색어"
        autoComplete="off"
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      />
      <button
        type="button"
        className={`icon-btn hs-toggle${open ? " active" : ""}`}
        aria-label="검색"
        onClick={onToggle}
      >
        <SearchIcon />
      </button>
    </form>
  );
}
