/*
 * 관리자 테마 스튜디오 (T7.11). screen-spec §5.6, 레퍼런스 admin/theme.js (localStorage → API 대체).
 *
 * 좌측: 프리셋 6종 · 강조색 · 톤/모서리/글꼴 · 카테고리 색(리뷰 타입칩은 accent 고정 안내, X-32).
 * 우측: 미리보기(홈/기사/카드 화면 토글 + 라이트/다크 토글). lib/theme.ts deriveTheme·tokensToCss
 * 재사용으로 공개 렌더와 토큰 파생이 일치한다.
 * dirty(Topbar) · 되돌리기(마지막 저장 복원) · 적용(updateTheme → 전체 무효화).
 * catColors 는 category.color 로 write-through(PUT 에 포함). theme_config 에는 6키만 영속.
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShell, Topbar, Segment, useToast } from "@/components/admin";
import {
  getTheme,
  updateTheme,
  type AdminThemeConfig,
} from "@/lib/admin/theme";
import { listCategories, type AdminCategory } from "@/lib/admin/categories";
import { AdminApiError } from "@/lib/admin/client";
import { ThemeControls } from "@/components/admin/theme/ThemeControls";
import {
  ThemePreview,
  type PreviewScreen,
  type PreviewMode,
} from "@/components/admin/theme/ThemePreview";
import { assignCatColors, type PresetDef } from "@/components/admin/theme/presets";
import { IconSun, IconMoon } from "@/components/admin";
import styles from "@/components/admin/theme/theme.module.css";

/** 미리보기 데모용 리뷰 칩(accent 고정, X-32) — 실제 카테고리가 아니라 타입칩 표현. */
const REVIEW_DEMO = { slug: "__review__", name: "리뷰", accent: true as const };

function cloneCfg(cfg: AdminThemeConfig): AdminThemeConfig {
  return { ...cfg, catColors: { ...cfg.catColors } };
}

export default function ThemeStudioPage() {
  const { toast } = useToast();

  const [cfg, setCfg] = useState<AdminThemeConfig | null>(null);
  const [saved, setSaved] = useState<AdminThemeConfig | null>(null);
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [screen, setScreen] = useState<PreviewScreen>("home");
  const [mode, setMode] = useState<PreviewMode>("light");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [theme, categories] = await Promise.all([getTheme(), listCategories()]);
      // catColors 는 category.color 가 단일 소스 — 응답 catColors 가 비어도 카테고리 색으로 보강.
      const merged: AdminThemeConfig = {
        ...theme,
        catColors: {
          ...Object.fromEntries(categories.map((c) => [c.slug, c.color])),
          ...(theme.catColors ?? {}),
        },
      };
      setCfg(merged);
      setSaved(cloneCfg(merged));
      setCats(categories);
      setMode(merged.mode === "dark" ? "dark" : "light");
      setDirty(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── 변형 ────────────────────────────────────────────────────
  const applyPreset = useCallback(
    (p: PresetDef) => {
      setCfg((cur) => {
        if (!cur) return cur;
        const slugs = cats.map((c) => c.slug);
        return {
          preset: p.id,
          accent: p.accent,
          tone: p.tone,
          radius: p.radius,
          font: p.font,
          mode: p.mode,
          catColors: assignCatColors(p.catPalette, slugs),
        };
      });
      setMode(p.mode === "dark" ? "dark" : "light");
      setDirty(true);
      toast(`${p.name} 프리셋 적용`);
    },
    [cats, toast],
  );

  const setKey = useCallback(
    <K extends keyof AdminThemeConfig>(key: K, value: AdminThemeConfig[K]) => {
      setCfg((cur) => {
        if (!cur) return cur;
        // 개별 키 변경은 프리셋에서 분리(빈 문자열 = 커스텀).
        return { ...cur, [key]: value, preset: "" };
      });
      setDirty(true);
    },
    [],
  );

  const setCatColor = useCallback((slug: string, color: string) => {
    setCfg((cur) => {
      if (!cur) return cur;
      return {
        ...cur,
        preset: "",
        catColors: { ...cur.catColors, [slug]: color },
      };
    });
    setDirty(true);
  }, []);

  const reset = useCallback(() => {
    if (saved) {
      setCfg(cloneCfg(saved));
      setMode(saved.mode === "dark" ? "dark" : "light");
    }
    setDirty(false);
    toast("마지막 저장 상태로 되돌렸습니다");
  }, [saved, toast]);

  const apply = useCallback(async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      const updated = await updateTheme(cfg);
      // 응답 catColors 보강(write-through 반영된 category.color).
      const merged: AdminThemeConfig = {
        ...updated,
        catColors: { ...cfg.catColors, ...(updated.catColors ?? {}) },
      };
      setCfg(merged);
      setSaved(cloneCfg(merged));
      setDirty(false);
      toast("테마가 적용되었습니다 · 공개 사이트에 반영됩니다");
    } catch (e) {
      const msg =
        e instanceof AdminApiError
          ? e.fields
            ? `검증 실패: ${Object.values(e.fields)[0]}`
            : e.message
          : "저장에 실패했습니다";
      toast(msg, "err");
    } finally {
      setSaving(false);
    }
  }, [cfg, toast]);

  const actions = useMemo(
    () => (
      <>
        <button type="button" className="btn" disabled={!dirty || saving} onClick={reset}>
          되돌리기
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!dirty || saving}
          onClick={() => void apply()}
        >
          {saving ? "적용 중…" : "변경사항 적용"}
        </button>
      </>
    ),
    [dirty, saving, reset, apply],
  );

  // 카테고리 목록(실제 + 리뷰 accent 데모/잠금 안내 행) — 컨트롤·미리보기 공용.
  const catRows = useMemo(
    () => [...cats.map((c) => ({ slug: c.slug, name: c.name })), REVIEW_DEMO],
    [cats],
  );

  return (
    <AdminShell>
      <Topbar
        title="테마"
        breadcrumb="사이트 전체 색·글꼴·모서리를 조절합니다"
        dirty={dirty}
        actions={actions}
      />
      <div className="page-body">
        {loadError ? (
          <div className={styles.loadError}>
            <p>테마를 불러오지 못했습니다.</p>
            <button type="button" className="btn" onClick={() => void load()}>
              다시 시도
            </button>
          </div>
        ) : loading || !cfg ? (
          <div className={styles.loadError}>불러오는 중…</div>
        ) : (
          <div className={styles.studio}>
            <section className={styles.controlPane}>
              <ThemeControls
                cfg={cfg}
                cats={catRows}
                onApplyPreset={applyPreset}
                onSetKey={setKey}
                onSetCatColor={setCatColor}
              />
            </section>

            <section className={styles.previewPane}>
              <div className={styles.previewPaneHead}>
                <Segment
                  value={screen}
                  onChange={(v) => setScreen(v as PreviewScreen)}
                  options={[
                    { value: "home", label: "홈" },
                    { value: "article", label: "기사" },
                    { value: "card", label: "카드" },
                  ]}
                />
                <button
                  type="button"
                  className={`icon-btn ${styles.modeBtn}`}
                  aria-label="라이트/다크 미리보기"
                  onClick={() => setMode((m) => (m === "dark" ? "light" : "dark"))}
                >
                  {mode === "dark" ? <IconMoon /> : <IconSun />}
                </button>
              </div>
              <div className={styles.previewWrap}>
                <ThemePreview cfg={cfg} screen={screen} mode={mode} cats={catRows} />
              </div>
            </section>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
