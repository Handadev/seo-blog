/*
 * 카테고리/리뷰 타입 칩 (X-32 칩 규칙).
 *
 * globals.css 계약(변경됨):
 *  - 카테고리 칩: <span class="chip cat" style={{ '--chip-c': category.color }}>
 *  - 리뷰 타입칩: <span class="chip review">  (accent 고정, --chip-c 미사용)
 *
 * 칩 규칙(X-32):
 *  - REVIEW  → [리뷰 타입칩(accent)] + [카테고리 칩]
 *  - ARTICLE → [카테고리 칩]만
 * <PostChips> 가 type 으로 조합을 결정한다.
 */
import type { CSSProperties } from "react";
import type { CategoryDto, PostType } from "@/lib/types";

/** CSS 커스텀 프로퍼티(--chip-c) 주입을 위한 타입 확장. */
type ChipStyle = CSSProperties & { "--chip-c"?: string };

interface CategoryChipProps {
  category: Pick<CategoryDto, "name" | "color">;
  /** 좌측 dot 표시 여부(레퍼런스 카드 칩은 dot 포함, rank-list 칩은 미포함). */
  dot?: boolean;
}

/** 카테고리 칩 — 색은 category.color 직독(X-2). */
export function CategoryChip({ category, dot = true }: CategoryChipProps) {
  const style: ChipStyle = { "--chip-c": category.color };
  return (
    <span className="chip cat" style={style}>
      {dot && <span className="dot" />}
      {category.name}
    </span>
  );
}

/** 리뷰 타입칩 — accent 고정(catColors 제외, X-32). */
export function ReviewChip({ dot = true }: { dot?: boolean }) {
  return (
    <span className="chip review">
      {dot && <span className="dot" />}
      리뷰
    </span>
  );
}

interface PostChipsProps {
  type: PostType;
  category: Pick<CategoryDto, "name" | "color">;
  dot?: boolean;
}

/**
 * 글 카드 칩 묶음 — X-32 규칙대로 조합.
 * REVIEW = [리뷰칩] + [카테고리칩], ARTICLE = [카테고리칩].
 */
export function PostChips({ type, category, dot = true }: PostChipsProps) {
  return (
    <>
      {type === "REVIEW" && <ReviewChip dot={dot} />}
      <CategoryChip category={category} dot={dot} />
    </>
  );
}
