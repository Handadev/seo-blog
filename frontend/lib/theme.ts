/*
 * 테마 토큰 파생 (T3.4) — 레퍼런스 admin/assets/theme.js buildTokens 이식.
 *
 * theme.js 는 브라우저에서 DOM probe 로 휘도를 실측하지만, 여기선 서버 컴포넌트에서
 * first paint 전에 CSS 변수를 주입해야 하므로 DOM 없이 색을 해석한다.
 * ThemeConfigDto(accent·tone·radius·font·mode)를 받아 라이트/다크 양쪽 토큰을 파생한다.
 *
 * globals.css 의 :root / html[data-theme="dark"] 토큰을 그대로 덮어쓰므로,
 * 키 이름은 globals.css 와 1:1 로 맞춘다. 사용자 light/dark 토글(data-theme)은 유지.
 */

import type { ThemeConfigDto } from "./types";

/** 배경 톤 — 중성색 hue(h)·미세 채도(c). theme.js TONES 동일. */
const TONES: Record<string, { h: number; c: number }> = {
  warm: { h: 70, c: 0.005 },
  neutral: { h: 250, c: 0.0 },
  cool: { h: 255, c: 0.007 },
};

/** 폰트 스택 — theme.js FONTS. pretendard 는 셀프호스팅 변수를 우선 참조. */
const FONTS: Record<string, string> = {
  pretendard:
    'var(--font-pretendard), "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
  system:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Apple SD Gothic Neo", sans-serif',
  serif: '"Noto Serif KR", "Nanum Myeongjo", Georgia, serif',
};

/** CSS 변수 키 → 값 맵. */
export type ThemeTokens = Record<string, string>;

/** 라이트/다크 양쪽 토큰 묶음 + 폰트 스택. */
export interface DerivedTheme {
  light: ThemeTokens;
  dark: ThemeTokens;
  /** color-scheme 결정용 — 사용자 토글 기본값. */
  defaultMode: "light" | "dark";
}

/**
 * on-accent 글자색 — accent 위에 올릴 흑/백 결정(theme.js onAccent 휘도 판정 이식).
 *
 * theme.js 는 실측 sRGB 로 상대휘도 L 을 구해 L>0.42 ? 다크 : 밝음. 서버엔 DOM 이 없어
 * oklch 의 L 채널을 직접 읽어 같은 임계(0.42)로 판정한다(oklch L 은 지각 밝기라 근사 일치).
 * hex(#rrggbb)면 sRGB 상대휘도를 계산해 동일 임계를 적용한다. 해석 실패 시 다크 글자.
 */
export function onAccent(color: string): string {
  const DARK = "#1c1404";
  const LIGHT = "#ffffff";

  const oklch = color.match(/oklch\(\s*([\d.]+%?)/i);
  if (oklch) {
    const raw = oklch[1];
    const l = raw.endsWith("%") ? parseFloat(raw) / 100 : parseFloat(raw);
    if (!Number.isNaN(l)) return l > 0.42 ? DARK : LIGHT;
  }

  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const int = parseInt(hex[1], 16);
    const lin = (c: number) => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const r = (int >> 16) & 0xff;
    const g = (int >> 8) & 0xff;
    const b = int & 0xff;
    const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return L > 0.42 ? DARK : LIGHT;
  }

  return DARK;
}

/** 한쪽 모드(light|dark) 토큰 파생 — theme.js buildTokens(st, mode). */
function buildTokens(cfg: ThemeConfigDto, mode: "light" | "dark"): ThemeTokens {
  const a = cfg.accent;
  const { h, c } = TONES[cfg.tone] ?? TONES.warm;
  const r = Number(cfg.radius) || 0;

  const t: ThemeTokens = {
    "--accent": a,
    "--on-accent": onAccent(a),
    "--radius": `${r}px`,
    "--radius-sm": `${Math.max(0, Math.round(r * 0.64))}px`,
    "--font": FONTS[cfg.font] ?? FONTS.pretendard,
  };

  if (mode === "dark") {
    // M15 "Dimmed Gray": 다크 표면(bg·surface·border·text)은 톤(h)·accent 와 무관하게
    // 쿨 그레이(hue 255)로 고정한다(레퍼런스 style.css 일치 — globals.css 정적 다크 블록과 동일값).
    // accent 계열만 accent 에서 유래(스튜디오 accent 선택 반영). 라이트는 기존 톤 유도 유지.
    t["--accent-strong"] = `color-mix(in oklch, ${a} 72%, white)`;
    t["--accent-soft"] = `color-mix(in oklch, ${a} 24%, oklch(0.37 0.012 255))`;
    t["--bg"] = "oklch(0.25 0.006 255)";
    t["--bg-subtle"] = "oklch(0.272 0.007 255)";
    t["--surface"] = "oklch(0.298 0.008 255)";
    t["--surface-2"] = "oklch(0.338 0.009 255)";
    t["--border"] = "oklch(0.4 0.011 255)";
    t["--border-strong"] = "oklch(0.47 0.013 255)";
    t["--text"] = "oklch(0.945 0.005 250)";
    t["--text-muted"] = "oklch(0.79 0.01 250)";
    t["--text-faint"] = "oklch(0.67 0.012 250)";
    t["--shadow-sm"] = "0 1px 2px oklch(0 0 0 / 0.4)";
    t["--shadow"] = "0 10px 34px -12px oklch(0 0 0 / 0.6)";
  } else {
    t["--accent-strong"] = `color-mix(in oklch, ${a} 84%, black)`;
    t["--accent-soft"] = `color-mix(in oklch, ${a} 14%, white)`;
    t["--bg"] = "#ffffff";
    t["--bg-subtle"] = `oklch(0.985 ${c} ${h})`;
    t["--surface"] = "#ffffff";
    t["--surface-2"] = `oklch(0.975 ${c} ${h})`;
    t["--border"] = `oklch(0.915 ${c} ${h})`;
    t["--border-strong"] = `oklch(0.86 ${c} ${h})`;
    t["--text"] = `oklch(0.22 0.006 ${h})`;
    t["--text-muted"] = `oklch(0.52 0.01 ${h})`;
    t["--text-faint"] = `oklch(0.66 0.01 ${h})`;
    t["--shadow-sm"] = "0 1px 2px oklch(0.2 0.02 60 / 0.05)";
    t["--shadow"] = "0 4px 24px -8px oklch(0.2 0.02 60 / 0.14)";
  }
  return t;
}

/** ThemeConfigDto → 라이트/다크 양쪽 토큰 파생(루트 주입용). */
export function deriveTheme(cfg: ThemeConfigDto): DerivedTheme {
  return {
    light: buildTokens(cfg, "light"),
    dark: buildTokens(cfg, "dark"),
    defaultMode: cfg.mode === "dark" ? "dark" : "light",
  };
}

/**
 * 토큰 맵 → "key:value;..." CSS 선언 문자열(style 블록 본문용).
 *
 * 값은 raw <style> 로 주입되므로(ThemeStyle dangerouslySetInnerHTML), CSS 컨텍스트를 탈출하는 문자
 * (`<` `>` `{` `}` `\` `;`)를 제거해 심층방어한다(H1). 정상 토큰값(oklch/hex/color-mix/px/폰트 스택)은
 * 이 문자를 포함하지 않아 무영향이다. 1차 방어는 백엔드 ThemeAdminService 의 색상 형식 검증이다.
 */
export function tokensToCss(tokens: ThemeTokens): string {
  return Object.entries(tokens)
    .map(([k, v]) => `${k}:${String(v).replace(/[<>{}\\;]/g, "")}`)
    .join(";");
}
