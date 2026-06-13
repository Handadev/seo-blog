/*
 * 카드 메타 라인 (.card-meta — 레퍼런스 카드 공통).
 *
 * REVIEW면 [★별점 · 날짜 · 읽기시간], ARTICLE이면 [날짜 · 읽기시간].
 * 별점은 accent 강조(레퍼런스 인라인 style 동일). 구분점 .sep 으로 연결.
 */
import { Fragment } from "react";
import type { PostSummary } from "@/lib/types";
import { relativeTime, readingTime, ratingLabel } from "./format";

export function CardMeta({ post }: { post: PostSummary }) {
  const rating = post.type === "REVIEW" ? ratingLabel(post.overallScore) : "";
  const time = relativeTime(post.publishedAt);
  const reading = readingTime(post.readMinutes);

  const items: { key: string; node: React.ReactNode }[] = [];
  if (rating) {
    items.push({
      key: "rating",
      node: (
        <span style={{ color: "var(--accent-strong)", fontWeight: 700 }}>
          {rating}
        </span>
      ),
    });
  }
  if (time) items.push({ key: "time", node: <span>{time}</span> });
  if (reading) items.push({ key: "reading", node: <span>{reading}</span> });

  if (items.length === 0) return null;

  return (
    <div className="card-meta">
      {items.map((item, i) => (
        <Fragment key={item.key}>
          {i > 0 && <span className="sep">·</span>}
          {item.node}
        </Fragment>
      ))}
    </div>
  );
}
