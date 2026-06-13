/*
 * 섹션 헤더 (.section-head — 레퍼런스 "최신 소식" 등).
 *
 * 좌측 제목(+선택 eyebrow), 우측 "더 보기 →" 링크. 홈 블록·목록 페이지 공용.
 */
import Link from "next/link";

interface SectionHeadProps {
  title: string;
  /** 상단 작은 라벨(예: "EDITOR'S PICK"). */
  eyebrow?: string;
  /** "더 보기" 링크 — 없으면 미표시. */
  moreHref?: string;
  /** 더 보기 텍스트(기본 "전체 보기 →"). */
  moreLabel?: string;
}

export function SectionHead({
  title,
  eyebrow,
  moreHref,
  moreLabel = "전체 보기 →",
}: SectionHeadProps) {
  return (
    <div className="section-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
      </div>
      {moreHref && (
        <Link className="more" href={moreHref}>
          {moreLabel}
        </Link>
      )}
    </div>
  );
}
