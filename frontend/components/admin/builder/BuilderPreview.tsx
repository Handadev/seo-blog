/*
 * 홈 빌더 실시간 미리보기 (T7.10). 레퍼런스 home-builder.js renderPreview/pvBlock 이식.
 *
 * 공개 블록 렌더러(@/components/public/blocks/BlockRenderer)는 서버 컴포넌트 + 데이터 fetch 라
 * 클라 실시간 미리보기엔 쓸 수 없다(태스크 허용 — "fetch 블록은 카드 플레이스홀더 간소화 허용").
 * 따라서 본문 블록만 스켈레톤 카드로 그린다. **미리보기는 disabled 블록도 표시**(태스크 요구) —
 * 끈 블록은 흐리게(off) 표기해 구조를 보여준다. 데스크톱/모바일 토글로 열 수·개수를 줄인다.
 */
"use client";

import type { AdminHomeBlock } from "@/lib/admin/home-layout";
import { AD_FORMAT_LABELS } from "./catalog";
import { adStatus } from "./blockMeta";
import styles from "./builder.module.css";

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const numOr = (v: unknown, d: number): number =>
  typeof v === "number" && Number.isFinite(v)
    ? v
    : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))
      ? Number(v)
      : d;

type Device = "desktop" | "mobile";

function Line({ variant }: { variant?: "t" | "sm" }) {
  return <div className={`${styles.pvLine}${variant ? ` ${styles[variant]}` : ""}`} />;
}

function SectionHead({ title }: { title: string }) {
  return (
    <div className={styles.pvbSectionHead}>
      <span className={styles.pvbSectionTitle}>{title}</span>
      <span className={styles.pvbMore} />
    </div>
  );
}

function PvBlock({ block, device }: { block: AdminHomeBlock; device: Device }) {
  const o = block.opts;
  const cap = (n: number) => Math.min(n, device === "mobile" ? 4 : 6);

  switch (block.type) {
    case "hero":
      return (
        <div className={styles.pvb}>
          <div className={styles.pvbLabel}>
            <span className={styles.pvDot} />
            {str(o.title) || "히어로"}
          </div>
          <div className={styles.pvHero}>
            <div className={styles.pvImg} />
            <div className={styles.pvTx}>
              <div className={styles.pvChip} />
              <Line variant="t" />
              <Line />
              <Line variant="sm" />
            </div>
          </div>
        </div>
      );
    case "feed": {
      const total = cap(numOr(o.count, 5));
      const rows = [];
      for (let i = 0; i < total; i++) {
        rows.push(
          <div key={`r${i}`} className={styles.pvFeedrow}>
            <div className={styles.pvImg} />
            <div className={styles.pvTx}>
              <div className={styles.pvChip} />
              <Line variant="t" />
              <Line variant="sm" />
            </div>
          </div>,
        );
        if (o.inAd && i === 1) {
          rows.push(
            <div key="ad" className={styles.pvAd}>
              AdSense · In-feed
            </div>,
          );
        }
      }
      return (
        <div className={styles.pvb}>
          <SectionHead title={str(o.title) || "리스트"} />
          <div>{rows}</div>
        </div>
      );
    }
    case "grid":
    case "category": {
      const cols = device === "mobile" ? 2 : numOr(o.cols, block.type === "grid" ? 3 : 2);
      const count = cap(numOr(o.count, block.type === "grid" ? 6 : 4));
      const cards = [];
      for (let i = 0; i < count; i++) {
        cards.push(
          <div key={i} className={styles.pvCard}>
            <div className={styles.pvImg} />
            <div className={styles.pvTx}>
              <div className={styles.pvChip} />
              <Line variant="t" />
              <Line variant="sm" />
            </div>
          </div>,
        );
      }
      return (
        <div className={styles.pvb}>
          <SectionHead title={str(o.title) || (block.type === "grid" ? "그리드" : "카테고리")} />
          <div
            className={styles.pvGridwrap}
            style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
          >
            {cards}
          </div>
        </div>
      );
    }
    case "ranking": {
      const count = cap(numOr(o.count, 5));
      const rows = [];
      for (let i = 0; i < count; i++) {
        rows.push(
          <div key={i} className={styles.pvRankrow}>
            <span className={styles.pvRankN}>{i + 1}</span>
            <div style={{ flex: 1 }}>
              <Line />
            </div>
          </div>,
        );
      }
      return (
        <div className={styles.pvb}>
          <SectionHead title={str(o.title) || "랭킹"} />
          <div className={styles.pvRank}>{rows}</div>
        </div>
      );
    }
    case "ad": {
      const st = adStatus(o);
      const ended = st?.key === "ended";
      const image = str(o.image);
      if (image) {
        return (
          <div className={styles.pvb}>
            <div className={`${styles.pvAdimg}${ended ? ` ${styles.ended}` : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt={str(o.alt)} />
              <span className={styles.pvAdtag}>
                AD{str(o.advertiser) ? ` · ${str(o.advertiser)}` : ""}
              </span>
              {ended && <span className={styles.pvAdover}>게재 종료</span>}
            </div>
          </div>
        );
      }
      const fmt = str(o.format);
      return (
        <div className={styles.pvb}>
          <div
            className={`${styles.pvAd}${fmt === "box" || fmt === "inarticle" ? ` ${styles.tall}` : ""}`}
          >
            직접 광고 · {AD_FORMAT_LABELS[fmt] ?? AD_FORMAT_LABELS.inarticle} · 이미지 미설정
          </div>
        </div>
      );
    }
    case "postList": {
      const display = str(o.display) || "list";
      if (display === "grid") {
        const cols = device === "mobile" ? 2 : 3;
        const cards = [];
        for (let i = 0; i < cap(6); i++) {
          cards.push(
            <div key={i} className={styles.pvCard}>
              <div className={styles.pvImg} />
              <div className={styles.pvTx}>
                <div className={styles.pvChip} />
                <Line variant="t" />
                <Line variant="sm" />
              </div>
            </div>,
          );
        }
        return (
          <div className={styles.pvb}>
            <SectionHead title={str(o.title) || "글 목록"} />
            <div
              className={styles.pvGridwrap}
              style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
            >
              {cards}
            </div>
          </div>
        );
      }
      const rows = [];
      for (let i = 0; i < cap(5); i++) {
        rows.push(
          <div key={i} className={styles.pvFeedrow}>
            <div className={styles.pvImg} />
            <div className={styles.pvTx}>
              <div className={styles.pvChip} />
              <Line variant="t" />
              <Line variant="sm" />
            </div>
          </div>,
        );
      }
      return (
        <div className={styles.pvb}>
          <SectionHead title={str(o.title) || "글 목록"} />
          <div>{rows}</div>
        </div>
      );
    }
    case "newsletter":
      return (
        <div className={styles.pvb}>
          <div className={styles.pvNews}>
            <div className={styles.pvNewsTitle}>{str(o.title) || "뉴스레터 구독"}</div>
            <Line variant="sm" />
            <div className={styles.pvNewsField} />
          </div>
        </div>
      );
    default:
      return null;
  }
}

interface Props {
  blocks: AdminHomeBlock[];
  device: Device;
}

export function BuilderPreview({ blocks, device }: Props) {
  // 미리보기는 disabled 블록도 표시(태스크 요구) — off 는 흐리게 표기.
  const visibleCount = blocks.filter((b) => b.enabled).length;

  return (
    <div className={`${styles.previewFrame} ${styles[device]}`}>
      <div className={styles.previewCount}>{visibleCount}개 블록 표시 중</div>
      <div className={styles.previewBody}>
        {blocks.length === 0 ? (
          <div className={styles.pvEmpty}>
            표시할 블록이 없습니다.
            <br />
            왼쪽에서 블록을 추가하세요.
          </div>
        ) : (
          blocks.map((b) => (
            <div key={b.uid} className={b.enabled ? undefined : styles.pvOff}>
              <PvBlock block={b} device={device} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
