/*
 * 테마 미리보기 (T7.11). 레퍼런스 admin/theme.js homeScreen/articleScreen/cardScreen 이식.
 *
 * 토큰 파생은 공개 렌더와 동일하게 lib/theme.ts deriveTheme·tokensToCss 를 재사용한다 —
 * 미리보기/공개 토큰이 어긋나지 않도록(태스크 핵심). 선택한 모드(light/dark)의 토큰을
 * 스코프 클래스(.tpvRoot)에 <style> 로 주입하고, font-family 는 --font 토큰을 따른다.
 *
 * 카테고리 칩/placeholder 색은 토큰이 아니라 catColors(=category.color, X-2)에서 가져온다.
 * 리뷰 카테고리(accent 고정, X-32)는 catColors 에 없으므로 강조색을 쓴다 — accent 플래그로 식별.
 *
 * 화면 조각은 컴포넌트가 아니라 순수 렌더 함수(노드 반환)로 만든다 — 렌더 중 컴포넌트 생성
 * 안티패턴(상태 리셋·재마운트)을 피하기 위함. cfg/cats 가 바뀌면 부모가 통째로 다시 그린다.
 */
"use client";

import { useId, type ReactNode } from "react";
import { deriveTheme, tokensToCss } from "@/lib/theme";
import type { AdminThemeConfig } from "@/lib/admin/theme";
import styles from "./theme.module.css";

export type PreviewScreen = "home" | "article" | "card";
export type PreviewMode = "light" | "dark";

interface CatMeta {
  slug: string;
  name: string;
  /** 강조색 고정(리뷰 — X-32). */
  accent?: boolean;
}

interface Props {
  cfg: AdminThemeConfig;
  screen: PreviewScreen;
  mode: PreviewMode;
  /** 칩·placeholder 색 산출용 카테고리(이름·강조 여부). */
  cats: CatMeta[];
}

export function ThemePreview({ cfg, screen, mode, cats }: Props) {
  const scope = useId().replace(/[:]/g, "");
  const cls = `tpv-${scope}`;

  // 공개와 동일 파생 — 선택 모드 토큰만 스코프에 주입(--surface-3 는 미리보기 보조 파생).
  const derived = deriveTheme(cfg);
  const tokens = mode === "dark" ? derived.dark : derived.light;
  const surface3 =
    mode === "dark"
      ? "color-mix(in oklch, var(--surface-2) 80%, white)"
      : "color-mix(in oklch, var(--surface-2) 92%, black)";
  const css = `.${cls}{${tokensToCss(tokens)};--surface-3:${surface3};font-family:var(--font)}`;

  const meta = (slug: string): CatMeta =>
    cats.find((c) => c.slug === slug) ?? { slug, name: slug };

  /** 칩 색 — 강조 고정이면 accent, 아니면 catColors[slug](없으면 text-muted). */
  const catColor = (slug: string): string => {
    const m = meta(slug);
    if (m.accent) return "var(--accent)";
    return cfg.catColors?.[slug] ?? "var(--text-muted)";
  };

  const chip = (slug: string, key?: string | number): ReactNode => {
    const m = meta(slug);
    if (m.accent) {
      return (
        <span
          key={key}
          className={styles.tpvChip}
          style={{ color: "var(--accent-strong)", background: "var(--accent-soft)" }}
        >
          {m.name}
        </span>
      );
    }
    const col = catColor(slug);
    return (
      <span
        key={key}
        className={styles.tpvChip}
        style={{ color: col, background: `color-mix(in oklch, ${col} 14%, transparent)` }}
      >
        {m.name}
      </span>
    );
  };

  const ph = (slug: string, fig?: boolean): ReactNode => (
    <div
      className={`${styles.tpvPh}${fig ? ` ${styles.tpvFig}` : ""}`}
      style={{ ["--ph-c" as string]: catColor(slug) }}
    />
  );

  const head: ReactNode = (
    <header className={styles.tpvHead}>
      <div className={styles.tpvBrand}>
        <span className={styles.tpvBrandMark}>W</span>와우<b>인포</b>
      </div>
      <nav className={styles.tpvNav}>
        <a className={styles.on}>홈</a>
        <a>자동차</a>
        <a>IT</a>
        <a>리뷰</a>
      </nav>
      <div className={styles.tpvHtools}>
        <span className={styles.ib} aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4-4" />
          </svg>
        </span>
      </div>
    </header>
  );

  // 카테고리 식별 — cats 의 처음 몇 개 + 리뷰(accent)를 데모에 쓴다.
  const demoSlugs = cats.map((c) => c.slug);
  const s0 = demoSlugs[0] ?? "cat";
  const s1 = demoSlugs[1] ?? s0;
  const s2 = demoSlugs[2] ?? s0;
  const reviewSlug = cats.find((c) => c.accent)?.slug ?? "reviews";

  function renderHome(): ReactNode {
    return (
      <>
        {head}
        <div className={styles.tpvPad}>
          <div className={styles.tpvHero}>
            {ph(s0)}
            <div className={styles.tpvHeroB}>
              {chip(reviewSlug)}
              <h2>제네시스 GV80 페이스리프트, 무엇이 달라졌나</h2>
              <p>한층 정제된 디자인과 새 인포테인먼트, 가격 인상폭까지 직접 타보며 따져봤다.</p>
              <div className={styles.tpvMeta}>김편집 · 2026.06.10</div>
            </div>
          </div>
          <div className={styles.tpvFeed}>
            <article className={styles.tpvPost}>
              {ph(s1)}
              <div className={styles.tpvPostB}>
                {chip(s1)}
                <h3>차량용 AI 어시스턴트 국내 정식 출시</h3>
                <p>음성만으로 길안내·공조·음악을 제어하는 차세대 비서.</p>
                <div className={styles.tpvMeta}>이기자 · 2026.06.09</div>
              </div>
            </article>
            <article className={styles.tpvPost}>
              {ph(s2)}
              <div className={styles.tpvPostB}>
                {chip(s2)}
                <h3>전기 SUV 4파전, 1회 충전 주행거리 실측 비교</h3>
                <p>겨울철 고속 주행에서 실제로 얼마나 갈까. 결과를 공개한다.</p>
                <div className={styles.tpvMeta}>박기자 · 2026.06.08</div>
              </div>
            </article>
          </div>
          <div className={styles.tpvNews}>
            <b>뉴스레터 구독</b>
            <p>매주 핵심 소식을 메일함으로 받아보세요.</p>
            <div className={styles.tpvNewsRow}>
              <span className={styles.tpvInp} />
              <span className={styles.tpvBtn}>구독</span>
            </div>
          </div>
        </div>
      </>
    );
  }

  function renderArticle(): ReactNode {
    const bars: [string, number, string][] = [
      ["디자인", 92, "4.6"],
      ["주행성능", 88, "4.4"],
      ["가성비", 74, "3.7"],
    ];
    return (
      <>
        {head}
        <div className={`${styles.tpvPad} ${styles.tpvArticle}`}>
          <div className={styles.tpvCrumb}>홈 › 리뷰 › 자동차</div>
          <div className={styles.tpvCats}>
            {chip(s0, "c0")}
            {chip(reviewSlug, "cr")}
          </div>
          <h1>제네시스 GV80 페이스리프트 심층 리뷰</h1>
          <p className={styles.tpvDek}>
            달라진 디자인과 주행 감성, 인상된 가격까지 — 2주간 1,200km를 타며 살폈다.
          </p>
          <div className={styles.tpvByline}>
            <span className={styles.tpvAv}>김</span>
            <div>
              <div className={styles.tpvNm}>김편집</div>
              <div className={styles.tpvDt}>2026.06.10 · 8분 분량</div>
            </div>
          </div>
          {ph(reviewSlug, true)}
          <p className={styles.tpvProse}>
            외관에서 가장 먼저 눈에 띄는 건 재해석된 그릴이다. 헤드램프와의 경계가 또렷해지면서{" "}
            <b>전면부 인상</b>이 시원해졌다. 실내로 들어오면 통합 디스플레이가 시선을 사로잡는다.
          </p>
          <div className={styles.tpvQuote}>
            &quot;완성도는 한 단계 올라섰고, 가격은 그만큼의 값을 한다.&quot;
          </div>
          <div className={styles.tpvVerdict}>
            <div className={styles.tpvRing}>
              <b>4.5</b>
            </div>
            <div>
              <div className={styles.tpvStars}>★★★★★</div>
              <div className={styles.tpvVt}>총평</div>
              <p>주행 질감과 마감 완성도가 동급 최고 수준의 럭셔리 SUV.</p>
            </div>
          </div>
          <div className={styles.tpvBars}>
            {bars.map(([k, w, v]) => (
              <div key={k} className={styles.tpvBarRow}>
                <span className={styles.tpvBarK}>{k}</span>
                <div className={styles.tpvBarTrack}>
                  <i style={{ width: `${w}%` }} />
                </div>
                <b>{v}</b>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  function renderCard(): ReactNode {
    const order = [s0, s1, s2, demoSlugs[3] ?? s0, reviewSlug, s0];
    const titles = [
      "비교 시승: 국산 대형 SUV 3종",
      "폴더블폰 내구성, 20만 번 접어봤다",
      "겨울철 전기차 실주행 거리 총정리",
      "도심 모빌리티, 전동 스쿠터 5종 비교",
      "무선 이어버드 사운드 블라인드 테스트",
      "하이브리드 vs 디젤, 5년 유지비 계산",
    ];
    return (
      <>
        {head}
        <div className={styles.tpvPad}>
          <div className={styles.tpvSec}>
            <div>
              <div className={styles.tpvEb}>EDITOR&apos;S PICK</div>
              <h2>최신 리뷰</h2>
            </div>
            <span className={styles.tpvMore}>더보기</span>
          </div>
          <div className={styles.tpvGrid}>
            {order.map((slug, i) => (
              <article key={i} className={styles.tpvGcard}>
                {ph(slug)}
                {chip(slug)}
                <h3>{titles[i]}</h3>
              </article>
            ))}
          </div>
          <div className={styles.tpvDivider} />
          <div className={styles.tpvSec}>
            <h2 className={styles.tpvSecH}>전체 카테고리</h2>
          </div>
          <div className={styles.tpvTags}>{cats.map((c) => chip(c.slug, c.slug))}</div>
        </div>
      </>
    );
  }

  const body =
    screen === "home" ? renderHome() : screen === "article" ? renderArticle() : renderCard();

  return (
    <div className={`${styles.tpvRoot} ${cls}`}>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className={styles.tpvCanvas}>
        <div className={styles.tpvChrome}>
          <span className={styles.d} />
          <span className={styles.d} />
          <span className={styles.d} />
          <span className={styles.tpvUrl}>wowinfo.kr</span>
        </div>
        <div className={styles.tpvScreen}>{body}</div>
      </div>
    </div>
  );
}
