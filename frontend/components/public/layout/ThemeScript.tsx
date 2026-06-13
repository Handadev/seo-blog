/*
 * FOUC 방지 테마 스크립트 (screen-spec §3.4).
 *
 * first paint 전에 <html data-theme> 를 주입한다. 우선순위:
 *   1) localStorage "ctd-theme"(사용자 토글 저장값)
 *   2) 없으면 사이트 기본 모드(theme_config.mode)
 *   3) 그래도 없으면 prefers-color-scheme
 * 서버에서 렌더된 인라인 <script> 라 hydration 이전에 동기 실행된다(레퍼런스 app.js 동작 이식).
 */

const STORAGE_KEY = "ctd-theme";

export function ThemeScript({ defaultMode }: { defaultMode: "light" | "dark" }) {
  // 문자열 주입 — defaultMode 는 "light"|"dark" 로 제한돼 인젝션 위험 없음.
  const js = `(function(){try{var k=${JSON.stringify(STORAGE_KEY)};var s=localStorage.getItem(k);var d=${JSON.stringify(
    defaultMode,
  )};var m=s||d||(matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",m);}catch(e){document.documentElement.setAttribute("data-theme",${JSON.stringify(
    defaultMode,
  )});}})();`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}
