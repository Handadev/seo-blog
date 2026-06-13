/*
 * 관리자 테마 API (api-spec §5.8, X-2, T7.11). 권한 SUPER_ADMIN(프록시/백엔드 강제).
 * 응답은 no-store(adminFetch 기본). CSRF 는 client.ts 가 자동 처리.
 *
 * 배럴(lib/admin/index.ts)을 건드리지 않기 위해 화면은 이 파일을 직접 import 한다:
 *   import { getTheme, updateTheme, type AdminThemeConfig } from "@/lib/admin/theme";
 *
 * 계약(backend ThemeAdminController·ThemeAdminService):
 *  - GET  /api/admin/theme → ThemeConfigDto{preset,accent,tone,radius,font,mode,catColors}.
 *  - PUT  /api/admin/theme  ThemeWriteRequest{preset,accent,tone,radius,font,mode,catColors}
 *      → theme_config 6키만 영속, catColors 는 category.color 로 write-through(영속 안 함).
 *      저장 시 사이트 전체 무효화. enum/범위 위반(preset/tone/radius/font/mode)은 422.
 *
 * 타입 정합: 공개 렌더(lib/theme.ts deriveTheme·tokensToCss)가 쓰는 ThemeConfigDto 와 동일해야
 * 미리보기 토큰 파생이 공개와 일치한다. 따라서 lib/types.ts 의 ThemeConfigDto 를 그대로 재사용한다.
 */

import { adminFetch } from "./client";
import type { ThemeConfigDto } from "@/lib/types";

// lib/theme.ts(deriveTheme·tokensToCss)와 정합 — 동일 ThemeConfigDto 를 재수출한다.
export type { ThemeConfigDto } from "@/lib/types";

/** 화면에서 다루는 테마 설정 — 공개 ThemeConfigDto 와 동일(catColors 필수). */
export type AdminThemeConfig = ThemeConfigDto;

/** 프리셋 6종(backend PRESETS). */
export type ThemePreset =
  | "classic-amber"
  | "midnight-blue"
  | "forest"
  | "rose-magazine"
  | "monochrome"
  | "sunset-coral";

/** 배경 톤(backend TONES). */
export type ThemeTone = "warm" | "neutral" | "cool";
/** 모서리 반경 px(backend RADII). */
export type ThemeRadius = 0 | 8 | 14 | 20;
/** 글꼴(backend FONTS). */
export type ThemeFont = "pretendard" | "system" | "serif";
/** 기본 모드(backend MODES). */
export type ThemeMode = "light" | "dark";

export const PRESET_IDS: readonly ThemePreset[] = [
  "classic-amber",
  "midnight-blue",
  "forest",
  "rose-magazine",
  "monochrome",
  "sunset-coral",
] as const;
export const TONE_VALUES: readonly ThemeTone[] = ["warm", "neutral", "cool"] as const;
export const RADIUS_VALUES: readonly ThemeRadius[] = [0, 8, 14, 20] as const;
export const FONT_VALUES: readonly ThemeFont[] = ["pretendard", "system", "serif"] as const;

const PATH = "/api/admin/theme";

/** 테마 조회 — no-store. */
export function getTheme(): Promise<AdminThemeConfig> {
  return adminFetch<AdminThemeConfig>(PATH);
}

/** 테마 저장 — 갱신된 전체(write-through 반영) 반환. catColors 포함 전송(category.color write-through). */
export function updateTheme(cfg: AdminThemeConfig): Promise<AdminThemeConfig> {
  return adminFetch<AdminThemeConfig>(PATH, {
    method: "PUT",
    json: {
      preset: cfg.preset,
      accent: cfg.accent,
      tone: cfg.tone,
      radius: cfg.radius,
      font: cfg.font,
      mode: cfg.mode,
      catColors: cfg.catColors,
    },
  });
}
