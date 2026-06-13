/*
 * 테마 프리셋·팔레트 데이터 (T7.11). 레퍼런스 admin/theme.js PRESETS·ACCENTS·CAT_SWATCHES 이식.
 *
 * 프리셋 id 는 backend ThemeAdminService PRESETS 와 1:1 정합해야 한다(저장 시 422 방지):
 *   classic-amber · midnight-blue · forest · rose-magazine · monochrome · sunset-coral.
 * (레퍼런스 theme.js 의 짧은 id(amber/midnight/…)는 백엔드 계약과 다르므로 정식 id 로 매핑한다.)
 *
 * catPalette 는 화면이 카테고리 수만큼 순환 배정해 catColors 초기값을 만든다(공개 catColors 는
 * category.color 가 단일 소스이므로, 프리셋 적용 = 카테고리 색 일괄 제안 → 저장 시 write-through).
 */

import type {
  ThemePreset,
  ThemeTone,
  ThemeRadius,
  ThemeFont,
  ThemeMode,
} from "@/lib/admin/theme";

export interface PresetDef {
  id: ThemePreset;
  name: string;
  desc: string;
  accent: string;
  tone: ThemeTone;
  radius: ThemeRadius;
  font: ThemeFont;
  mode: ThemeMode;
  /** 카테고리 색 일괄 제안 팔레트(개수만큼 순환 배정). */
  catPalette: string[];
}

export const PRESETS: PresetDef[] = [
  {
    id: "classic-amber",
    name: "클래식 앰버",
    desc: "따뜻한 골드 액센트. 와우인포 기본 톤.",
    accent: "oklch(0.70 0.16 65)",
    tone: "warm",
    radius: 14,
    font: "pretendard",
    mode: "light",
    catPalette: [
      "oklch(0.60 0.13 250)",
      "oklch(0.62 0.15 300)",
      "oklch(0.60 0.13 160)",
      "oklch(0.62 0.12 210)",
      "oklch(0.65 0.18 30)",
      "oklch(0.57 0.19 350)",
    ],
  },
  {
    id: "midnight-blue",
    name: "미드나잇 블루",
    desc: "차분한 블루 + 쿨 그레이. 테크 매체 무드.",
    accent: "oklch(0.60 0.16 250)",
    tone: "cool",
    radius: 8,
    font: "pretendard",
    mode: "light",
    catPalette: [
      "oklch(0.60 0.16 250)",
      "oklch(0.56 0.18 285)",
      "oklch(0.62 0.11 200)",
      "oklch(0.60 0.10 230)",
      "oklch(0.58 0.13 160)",
      "oklch(0.58 0.16 320)",
    ],
  },
  {
    id: "forest",
    name: "포레스트",
    desc: "내추럴 그린. 신뢰감 있는 리뷰 톤.",
    accent: "oklch(0.60 0.13 155)",
    tone: "neutral",
    radius: 14,
    font: "pretendard",
    mode: "light",
    catPalette: [
      "oklch(0.60 0.13 155)",
      "oklch(0.58 0.11 185)",
      "oklch(0.62 0.13 128)",
      "oklch(0.56 0.09 215)",
      "oklch(0.64 0.13 95)",
      "oklch(0.55 0.10 250)",
    ],
  },
  {
    id: "rose-magazine",
    name: "로즈 매거진",
    desc: "명조체 + 로즈 액센트. 잡지 같은 감성.",
    accent: "oklch(0.62 0.21 14)",
    tone: "warm",
    radius: 8,
    font: "serif",
    mode: "light",
    catPalette: [
      "oklch(0.62 0.19 18)",
      "oklch(0.64 0.16 42)",
      "oklch(0.55 0.20 350)",
      "oklch(0.58 0.15 305)",
      "oklch(0.60 0.14 250)",
      "oklch(0.60 0.13 160)",
    ],
  },
  {
    id: "monochrome",
    name: "모노크롬",
    desc: "무채색 미니멀. 각진 모서리로 정제된 느낌.",
    accent: "oklch(0.34 0.01 260)",
    tone: "neutral",
    radius: 0,
    font: "system",
    mode: "light",
    catPalette: [
      "oklch(0.50 0.02 260)",
      "oklch(0.62 0.02 260)",
      "oklch(0.42 0.02 260)",
      "oklch(0.56 0.025 260)",
      "oklch(0.46 0.02 260)",
      "oklch(0.66 0.02 260)",
    ],
  },
  {
    id: "sunset-coral",
    name: "선셋 코랄",
    desc: "생기 있는 코랄 + 둥근 모서리.",
    accent: "oklch(0.66 0.18 32)",
    tone: "warm",
    radius: 20,
    font: "pretendard",
    mode: "light",
    catPalette: [
      "oklch(0.65 0.18 30)",
      "oklch(0.68 0.16 55)",
      "oklch(0.61 0.20 12)",
      "oklch(0.66 0.15 80)",
      "oklch(0.60 0.15 330)",
      "oklch(0.60 0.13 200)",
    ],
  },
];

/** 강조색 큐레이션 팔레트(레퍼런스 ACCENTS). */
export const ACCENTS: { name: string; v: string }[] = [
  { name: "앰버", v: "oklch(0.70 0.16 65)" },
  { name: "오렌지", v: "oklch(0.68 0.17 47)" },
  { name: "코랄", v: "oklch(0.66 0.18 28)" },
  { name: "로즈", v: "oklch(0.62 0.21 14)" },
  { name: "바이올렛", v: "oklch(0.56 0.20 300)" },
  { name: "블루", v: "oklch(0.60 0.16 250)" },
  { name: "틸", v: "oklch(0.62 0.10 200)" },
  { name: "그린", v: "oklch(0.60 0.13 155)" },
  { name: "슬레이트", v: "oklch(0.42 0.02 260)" },
];

/** 카테고리 색 선택용 큐레이션(색상환 전반, 레퍼런스 CAT_SWATCHES). */
export const CAT_SWATCHES: string[] = [
  "oklch(0.60 0.13 250)",
  "oklch(0.62 0.12 210)",
  "oklch(0.60 0.11 195)",
  "oklch(0.60 0.13 160)",
  "oklch(0.62 0.14 142)",
  "oklch(0.66 0.15 95)",
  "oklch(0.66 0.16 55)",
  "oklch(0.65 0.18 30)",
  "oklch(0.61 0.20 12)",
  "oklch(0.57 0.19 350)",
  "oklch(0.56 0.20 300)",
  "oklch(0.48 0.02 260)",
];

/** 톤·글꼴 라벨(세그먼트/셀렉트). */
export const TONE_LABELS: Record<ThemeTone, string> = {
  warm: "따뜻",
  neutral: "중성",
  cool: "차가움",
};
export const FONT_LABELS: Record<ThemeFont, string> = {
  pretendard: "Pretendard",
  system: "시스템",
  serif: "명조 (Serif)",
};

/** catPalette 를 카테고리 slug 배열에 순환 배정 → {slug: color}. */
export function assignCatColors(
  palette: string[],
  slugs: string[],
): Record<string, string> {
  const m: Record<string, string> = {};
  slugs.forEach((slug, i) => {
    m[slug] = palette[i % palette.length];
  });
  return m;
}
