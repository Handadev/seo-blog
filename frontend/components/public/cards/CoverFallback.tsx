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

/**
 * 커버 large variant URL → 반응형 srcset(성능, Lighthouse #3 image-delivery).
 * 백엔드는 업로드마다 thumb(400)/body(800)/large(1600)를 항상 생성하고
 * (ImageProcessingService.encodeVariants), ImagePicker 는 커버에 large URL 을 저장한다.
 * 파일명 규칙: base(body)=`{uuid}.{ext}`(접미사 없음)·thumb=`{uuid}-thumb.{ext}`·large=`{uuid}-large.{ext}`.
 * 따라서 large URL 에서 body/thumb URL 을 유도해 srcset 을 만든다. large 패턴이 아니면
 * (애니메이션 GIF·ORIGINAL 포맷·외부 URL — variant 가 없을 수 있음) null → 단일 src 유지(404 방지).
 */
function deriveCoverSrcSet(src: string): string | null {
  const m = src.match(/-large\.(webp|avif)$/);
  if (!m) return null;
  const ext = m[1];
  const body = src.replace(/-large\.(webp|avif)$/, `.${ext}`);
  const thumb = src.replace(/-large\.(webp|avif)$/, `-thumb.${ext}`);
  return `${thumb} 400w, ${body} 800w, ${src} 1600w`;
}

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
  /**
   * LCP 우선순위(성능). true면 lazy 해제 + fetchPriority=high 로 즉시 로드.
   * 첫 화면(above-the-fold) 단일 커버(상세 페이지)에만 사용. 목록 카드는 기본값(lazy) 유지.
   */
  priority?: boolean;
  /**
   * 반응형 sizes(성능). srcset(large→body→thumb 유도)과 함께 표시 너비를 알려 과대 이미지 전송을 막는다.
   * 미지정 시 브라우저는 100vw 로 가정(가장 큰 후보 선택) — 저트래픽 경로(검색·미리보기)는 생략 가능.
   */
  sizes?: string;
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
  priority = false,
  sizes,
}: CoverFallbackProps) {
  const isReview = type === "REVIEW";
  const ratioCls = `ratio-${ratio}`;

  if (src) {
    // 실제 이미지: .ph 미사용(PHOTO 배지·placeholder 그라데이션 회피). 비율은 ratio 클래스로 예약.
    const imgCls = [ratioCls, className].filter(Boolean).join(" ");
    // 포커스 지점(M21.3) — null/누락이면 중앙(50%). 다비율(16:9·4:3)에서 잘림 위치 제어.
    const objectPosition = `${focusX ?? 50}% ${focusY ?? 50}%`;
    // 반응형(성능): large variant URL 이면 thumb/body/large srcset 유도. 아니면 단일 src(404 방지).
    const srcSet = deriveCoverSrcSet(src);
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
          // 반응형(성능): srcSet 이 있을 때만 srcSet+sizes 부여. sizes 미지정 경로는 100vw 폴백(무해).
          {...(srcSet ? { srcSet, sizes } : {})}
          // LCP(성능): priority면 즉시 로드(eager·fetchPriority=high), 아니면 lazy 유지.
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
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
