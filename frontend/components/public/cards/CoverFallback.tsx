/*
 * 커버 이미지 + 폴백 placeholder (data-model "cover_image 사용처").
 *
 * cover_image 가 있으면 <img>, 없으면 .ph 자리표시자를 렌더한다.
 * globals.css 계약(변경됨): 카테고리색은 인라인 style={{ '--ph-c': category.color }} 로 주입.
 * 리뷰 타입은 .ph.review (accent 고정). --ph-c 누락 시 globals.css 가 accent 로 폴백.
 */
import type { CSSProperties } from "react";
import type { PostType } from "@/lib/types";
import { PhotoIcon } from "@/components/public/icons";

type PhStyle = CSSProperties & { "--ph-c"?: string };

/** 지원하는 종횡비 클래스(globals.css .ratio-*). */
export type CoverRatio = "16-9" | "4-3" | "1-1" | "21-9";

interface CoverFallbackProps {
  /** 커버 이미지 URL — 빈 문자열/누락이면 placeholder. */
  src?: string | null;
  alt?: string;
  /** 종횡비 클래스. */
  ratio?: CoverRatio;
  /** REVIEW면 accent 고정(.ph.review), 그 외 카테고리색 주입. */
  type?: PostType;
  /** 카테고리 색(--ph-c). type=REVIEW면 무시(accent 고정). */
  categoryColor?: string;
  /** 추가 클래스(예: 사이드바 mini 폭 조정 외). */
  className?: string;
  /** 커버 포커스 지점 X(0~100%, M21.3) — null/누락이면 중앙(50). object-position 가로. */
  focusX?: number | null;
  /** 커버 포커스 지점 Y(0~100%, M21.3) — null/누락이면 중앙(50). object-position 세로. */
  focusY?: number | null;
}

/**
 * 커버 표시. 이미지가 있으면 <img>(.ph 컨테이너로 비율 유지), 없으면 placeholder.
 * REVIEW는 .ph.review(accent), ARTICLE은 --ph-c=categoryColor.
 */
export function CoverFallback({
  src,
  alt = "",
  ratio = "4-3",
  type = "ARTICLE",
  categoryColor,
  className = "",
  focusX,
  focusY,
}: CoverFallbackProps) {
  const isReview = type === "REVIEW";
  const ratioCls = `ratio-${ratio}`;

  if (src) {
    // 실제 이미지: .ph 미사용(PHOTO 배지·placeholder 그라데이션 회피). 비율은 ratio 클래스로 예약.
    const imgCls = [ratioCls, className].filter(Boolean).join(" ");
    // 포커스 지점(M21.3) — null/누락이면 중앙(50%). 다비율(16:9·4:3)에서 잘림 위치 제어.
    const objectPosition = `${focusX ?? 50}% ${focusY ?? 50}%`;
    return (
      <div
        className={imgCls}
        style={{ overflow: "hidden", borderRadius: "var(--radius-sm)" }}
      >
        {/* 외부 이미지 — public 영역은 next/image 미사용(임의 도메인·CLS는 ratio 로 예약). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition }}
        />
      </div>
    );
  }

  // placeholder: .ph + 카테고리색(--ph-c) 또는 리뷰 accent(.ph.review).
  const reviewCls = isReview ? "review" : "";
  const cls = ["ph", ratioCls, reviewCls, className].filter(Boolean).join(" ");
  const style: PhStyle = !isReview && categoryColor ? { "--ph-c": categoryColor } : {};
  return (
    <div className={cls} style={style}>
      <PhotoIcon />
    </div>
  );
}
