/*
 * 에디터 내 본문 미리보기 (M6 — T6.20, screen-spec §5.4.2 — 공개 prose 일치).
 *
 * 공개 상세와 동일한 컴포넌트(ProseBody·ReviewBlock·SpecTable)로 본문·리뷰를 렌더해
 * WYSIWYG 를 확인한다. 토큰 새 탭 프리뷰와 별개로, 저장 없이 즉시 보는 인라인 미리보기.
 * 공개 .prose / review 스타일은 globals.css(공개) 소속이라 admin 스코프에선 일부 토큰만
 * 적용될 수 있으나, 구조·텍스트 흐름 확인 용도로는 충분하다.
 */
"use client";

import { ProseBody } from "@/app/(public)/posts/[slug]/ProseBody";
import { ReviewBlock, SpecTable } from "@/components/public/review";
import type { ReviewDetailDto, SpecGroup } from "@/lib/types";
import type { PostFormState } from "./form-types";

export function PreviewPane({ form }: { form: PostFormState }) {
  const review: ReviewDetailDto | null = form.isReview
    ? {
        overallScore: form.review.overallScore || "0",
        subjectName: form.review.subjectName || form.title || null,
        verdictTitle: form.review.verdictTitle,
        verdictSummary: form.review.verdictSummary,
        scoreBars: form.review.scoreBars,
        pros: form.review.pros,
        cons: form.review.cons,
        quickSpecs: form.review.quickSpecs,
        specTable: wrapSpec(form.review.specRows),
      }
    : null;

  return (
    <div className="prose-preview" style={{ padding: "8px 4px" }}>
      <h1 style={{ fontSize: 28, lineHeight: 1.25, margin: "0 0 10px" }}>
        {form.title || "(제목 없음)"}
      </h1>
      {form.dek && <p className="dek" style={{ color: "var(--text-muted)" }}>{form.dek}</p>}

      {review && <ReviewBlock review={review} />}
      <ProseBody html={form.body} />
      {review && <SpecTable groups={review.specTable} />}
    </div>
  );
}

/** specRows(플랫) → 단일 그룹(X-26) — 미리보기에서도 저장 형태와 동일하게 묶는다. */
function wrapSpec(rows: { label: string; value: string }[]): SpecGroup[] {
  return rows.length > 0 ? [{ group: "", rows }] : [];
}
