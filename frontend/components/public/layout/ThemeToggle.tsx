"use client";
/*
 * 테마 토글 버튼 (레퍼런스 app.js toggleTheme 이식).
 *
 * <html data-theme> 를 light↔dark 로 뒤집고 localStorage("ctd-theme")에 저장한다.
 * sun/moon SVG 가시성은 globals.css(.theme-btn .moon / html[data-theme=dark] ...)가 처리하므로
 * 둘 다 렌더만 하면 된다. 초기 data-theme 주입은 ThemeScript 가 first paint 전에 끝낸다.
 */
import { SunIcon, MoonIcon } from "@/components/public/icons";

const STORAGE_KEY = "ctd-theme";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* localStorage 차단 환경 무시 */
    }
  }

  return (
    <button
      type="button"
      className="icon-btn theme-btn"
      aria-label="테마 전환"
      onClick={toggle}
    >
      <SunIcon />
      <MoonIcon />
    </button>
  );
}
