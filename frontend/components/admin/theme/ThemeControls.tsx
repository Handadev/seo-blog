/*
 * 테마 스튜디오 좌측 컨트롤 (T7.11). 레퍼런스 admin/theme.js 좌측 패널 이식.
 *
 * 프리셋 6종 그리드 · 강조색(큐레이션 팔레트 + 직접 선택) · 톤/모서리/글꼴 세그먼트 ·
 * 카테고리 색 행(리뷰=강조 고정 잠금, X-32). 모든 변경은 콜백으로 상위에 전달(상위가 dirty·미리보기).
 * 프리셋 선택 시 accent/tone/radius/font/mode + catColors 일괄 제안(onApplyPreset).
 */
"use client";

import { Segment, Select } from "@/components/admin";
import type {
  AdminThemeConfig,
  ThemeTone,
  ThemeRadius,
  ThemeFont,
} from "@/lib/admin/theme";
import { TONE_VALUES, RADIUS_VALUES, FONT_VALUES } from "@/lib/admin/theme";
import {
  PRESETS,
  ACCENTS,
  CAT_SWATCHES,
  TONE_LABELS,
  FONT_LABELS,
  type PresetDef,
} from "./presets";
import styles from "./theme.module.css";

interface CatRow {
  slug: string;
  name: string;
  accent?: boolean;
}

interface Props {
  cfg: AdminThemeConfig;
  cats: CatRow[];
  onApplyPreset: (preset: PresetDef) => void;
  /** theme_config 단일 키 변경(프리셋 분리됨). */
  onSetKey: <K extends keyof AdminThemeConfig>(key: K, value: AdminThemeConfig[K]) => void;
  onSetCatColor: (slug: string, color: string) => void;
}

export function ThemeControls({
  cfg,
  cats,
  onApplyPreset,
  onSetKey,
  onSetCatColor,
}: Props) {
  const accentMatched = ACCENTS.some((a) => a.v === cfg.accent);

  return (
    <div className={styles.controls}>
      {/* 프리셋 */}
      <div className={styles.ctlGroup}>
        <h3 className={styles.ctlLabel}>프리셋</h3>
        <div className={styles.presetGrid}>
          {PRESETS.map((p) => {
            // 스와치 스트립 — 강조색 + 표면/경계 근사색.
            const strip = [p.accent, "var(--surface-2)", "var(--surface-3)", "var(--border-strong)"];
            return (
              <button
                key={p.id}
                type="button"
                className={`${styles.presetCard}${cfg.preset === p.id ? ` ${styles.on}` : ""}`}
                onClick={() => onApplyPreset(p)}
              >
                <span className={styles.pcCheck} aria-hidden>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                <span className={styles.swatchStrip}>
                  <span style={{ background: strip[0] }} />
                  <span style={{ background: strip[1] }} />
                  <span style={{ background: strip[2] }} />
                  <span style={{ background: strip[3] }} />
                </span>
                <span className={styles.pcName}>{p.name}</span>
                <span className={styles.pcDesc}>{p.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 강조색 */}
      <div className={styles.ctlGroup}>
        <h3 className={styles.ctlLabel}>강조색</h3>
        <div className={styles.swatches}>
          {ACCENTS.map((a) => (
            <button
              key={a.v}
              type="button"
              title={a.name}
              aria-label={`강조색 ${a.name}`}
              className={`${styles.swatchBtn}${cfg.accent === a.v ? ` ${styles.on}` : ""}`}
              style={{ background: a.v }}
              onClick={() => onSetKey("accent", a.v)}
            />
          ))}
          <label
            className={styles.swatchCustom}
            title="직접 선택"
            data-custom={!accentMatched || undefined}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
              <path d="M12 5v14M5 12h14" />
            </svg>
            <input
              type="color"
              aria-label="강조색 직접 선택"
              onChange={(e) => onSetKey("accent", e.target.value)}
            />
          </label>
        </div>
      </div>

      {/* 톤 */}
      <div className={styles.ctlGroup}>
        <h3 className={styles.ctlLabel}>배경 톤</h3>
        <Segment
          value={cfg.tone}
          options={TONE_VALUES.map((t) => ({ value: t, label: TONE_LABELS[t] }))}
          onChange={(v) => onSetKey("tone", v as ThemeTone)}
        />
      </div>

      {/* 모서리 */}
      <div className={styles.ctlGroup}>
        <h3 className={styles.ctlLabel}>모서리</h3>
        <Segment
          value={String(cfg.radius)}
          options={RADIUS_VALUES.map((r) => ({ value: String(r), label: `${r}` }))}
          onChange={(v) => onSetKey("radius", Number(v) as ThemeRadius)}
        />
      </div>

      {/* 글꼴 */}
      <div className={styles.ctlGroup}>
        <h3 className={styles.ctlLabel}>글꼴</h3>
        <Select
          value={cfg.font}
          options={FONT_VALUES.map((f) => ({ value: f, label: FONT_LABELS[f] }))}
          onChange={(e) => onSetKey("font", e.target.value as ThemeFont)}
        />
      </div>

      {/* 카테고리 색 */}
      <div className={styles.ctlGroup}>
        <div className={styles.ctlLabelRow}>
          <h3 className={styles.ctlLabel}>카테고리 색</h3>
          <span className={styles.ctlCount}>{cats.length}개</span>
        </div>
        <p className={styles.ctlHint}>
          리뷰 타입 칩은 강조색을 고정 사용합니다(개별 설정 불가).
        </p>
        <div className={styles.catRows}>
          {cats.map((c) => {
            if (c.accent) {
              return (
                <div key={c.slug} className={`${styles.catRow} ${styles.locked}`}>
                  <div className={styles.catId}>
                    <span
                      className={styles.tpvChip}
                      style={{ color: "var(--accent-strong)", background: "var(--accent-soft)" }}
                    >
                      {c.name}
                    </span>
                    <span className={styles.catSlug}>{c.slug}</span>
                  </div>
                  <span className={styles.catLock}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <rect x="5" y="11" width="14" height="9" rx="2" />
                      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                    </svg>
                    강조색 사용
                  </span>
                </div>
              );
            }
            const cur = cfg.catColors?.[c.slug];
            const custom = cur !== undefined && CAT_SWATCHES.indexOf(cur) === -1;
            return (
              <div key={c.slug} className={styles.catRow}>
                <div className={styles.catId}>
                  <span
                    className={styles.tpvChip}
                    style={{
                      color: cur ?? "var(--text-muted)",
                      background: `color-mix(in oklch, ${cur ?? "var(--text-muted)"} 14%, transparent)`,
                    }}
                  >
                    {c.name}
                  </span>
                  <span className={styles.catSlug}>{c.slug}</span>
                </div>
                <div className={styles.swatches}>
                  {CAT_SWATCHES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-label={`${c.name} 색`}
                      className={`${styles.swatchBtn} ${styles.sm}${cur === v ? ` ${styles.on}` : ""}`}
                      style={{ background: v }}
                      onClick={() => onSetCatColor(c.slug, v)}
                    />
                  ))}
                  <label
                    className={`${styles.swatchCustom} ${styles.sm}`}
                    title="직접 선택"
                    data-custom={custom || undefined}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    <input
                      type="color"
                      aria-label={`${c.name} 색 직접 선택`}
                      onChange={(e) => onSetCatColor(c.slug, e.target.value)}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
