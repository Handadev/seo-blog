/*
 * 테마 토큰 주입 <style> (screen-spec §3.4, T3.4).
 *
 * theme_config 파생 토큰(deriveTheme)을 globals.css 토큰 위에 덮어쓴다.
 *   :root                      → 라이트 토큰
 *   html[data-theme="dark"]    → 다크 토큰
 * 사용자 토글(data-theme)이 어느 쪽을 적용할지 고르고, 양쪽 다 theme_config 색으로 파생된다.
 * 카테고리 칩/placeholder 색은 토큰이 아니라 category.color 인라인 주입이라 여기 미포함(X-2).
 */
import type { DerivedTheme } from "@/lib/theme";
import { tokensToCss } from "@/lib/theme";

export function ThemeStyle({ theme }: { theme: DerivedTheme }) {
  const css = `:root{${tokensToCss(theme.light)}}html[data-theme="dark"]{${tokensToCss(
    theme.dark,
  )}}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
