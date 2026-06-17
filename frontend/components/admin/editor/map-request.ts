/*
 * 폼 상태 → API 요청 매핑 (M6 — T6.20).
 *
 * PostFormState 를 PostWriteRequest 로 변환한다:
 *  - isReview → type(REVIEW/ARTICLE), 리뷰 폼 → review(스펙표 단일 그룹 래핑 X-26).
 *  - 예약 발행 = status:"DRAFT" + 미래 publishedAt(UTC). **status="SCHEDULED" 는 전송 금지**
 *    (백엔드 write 는 DRAFT|PUBLISHED 만 허용 → 422). 스케줄러가 publishedAt 도래 시 PUBLISHED 로 전환.
 *  - tags → tagNames(즉석 생성).
 *  - 빈 문자열 SEO 필드는 그대로 전송(백엔드가 폴백 처리) — undefined 로 떨구지 않는다.
 */
import type { PostWriteRequest, AdminReviewDetail, AdminPostDetail } from "@/lib/admin";
import type { SpecGroup } from "@/lib/types";
import type { PostFormState, ReviewFormState } from "./form-types";
import { emptyForm, emptyReview } from "./form-types";
import { kstLocalToUtcIso, utcIsoToKstLocal, isFutureKst } from "./datetime";

/** 리뷰 폼 → AdminReviewDetail. specRows 를 단일 그룹으로 래핑(X-26). */
function toReviewDetail(r: ReviewFormState): AdminReviewDetail {
  const specTable: SpecGroup[] =
    r.specRows.length > 0 ? [{ group: "", rows: r.specRows.map((s) => ({ label: s.label, value: s.value })) }] : [];
  return {
    overallScore: r.overallScore || "0",
    subjectName: r.subjectName || null,
    verdictTitle: r.verdictTitle,
    verdictSummary: r.verdictSummary,
    scoreBars: r.scoreBars,
    pros: r.pros.filter((p) => p.trim() !== ""),
    cons: r.cons.filter((c) => c.trim() !== ""),
    quickSpecs: r.quickSpecs.filter((q) => q.label.trim() !== ""),
    specTable,
  };
}

/**
 * 저장용 요청 본문. forStatus 로 명시적 상태를 덮어쓸 수 있다(임시저장=DRAFT, 발행=PUBLISHED/예약).
 * 예약(발행 버튼 + 미래 schedule): **status="DRAFT" + publishedAt(UTC)** — SCHEDULED 전송 안 함.
 * 즉시 발행: status="PUBLISHED". 자동저장(forStatus 없음): 현재 form.status 유지(SCHEDULED 불가능).
 */
export function buildWriteRequest(
  form: PostFormState,
  forStatus?: "DRAFT" | "PUBLISHED",
): PostWriteRequest {
  const wantPublish = forStatus === "PUBLISHED";
  const scheduled = wantPublish && form.schedule !== "" && isFutureKst(form.schedule);

  // 백엔드 write 허용값은 DRAFT|PUBLISHED 뿐. 예약은 DRAFT + 미래 publishedAt 로 표현.
  const status: "DRAFT" | "PUBLISHED" = scheduled
    ? "DRAFT"
    : (forStatus ?? form.status);

  const publishedAt = scheduled ? kstLocalToUtcIso(form.schedule) : undefined;

  const req: PostWriteRequest = {
    type: form.isReview ? "REVIEW" : "ARTICLE",
    slug: form.slug || undefined,
    categoryId: form.categoryId ?? 0,
    title: form.title,
    dek: form.dek,
    body: form.body,
    status,
    layout: form.layout,
    coverImage: form.coverImage || undefined,
    coverImageAlt: form.coverImageAlt || undefined,
    // 커버 포커스 지점(M21.3) — 좌표만 저장(복사본 미생성). 커버 없으면 null(중앙 폴백).
    coverFocusX: form.coverImage ? form.coverFocusX : null,
    coverFocusY: form.coverImage ? form.coverFocusY : null,
    // 글별 작성자명 override(M19.8) — 미입력("")은 null(계정 display_name 폴백).
    authorName: form.authorName.trim() || null,
    tagNames: form.tags,
    metaTitle: form.metaTitle || undefined,
    metaDescription: form.metaDescription || undefined,
    ogImage: form.ogImage || undefined,
    canonicalUrl: form.canonicalUrl || undefined,
    robotsIndex: form.robotsIndex,
  };
  if (publishedAt) req.publishedAt = publishedAt;
  if (form.isReview) req.review = toReviewDetail(form.review);
  return req;
}

/** 편집 로드 — AdminPostDetail → PostFormState. */
export function detailToForm(d: AdminPostDetail): PostFormState {
  const base = emptyForm();
  const isReview = d.type === "REVIEW";
  // 예약글 판별(CRITICAL-3) — 두 경우 모두 커버해 예약 시각 소실을 막는다:
  //  ① 백엔드가 SCHEDULED 파생 status 로 내려주는 경우, 또는
  //  ② DRAFT + 미래 publishedAt 으로 내려주는 경우.
  const futurePublish =
    !!d.publishedAt && Date.parse(d.publishedAt) > Date.now();
  const isScheduled =
    d.status === "SCHEDULED" || (d.status === "DRAFT" && futurePublish);
  const schedule = isScheduled && d.publishedAt ? utcIsoToKstLocal(d.publishedAt) : "";
  // 예약글 seg 는 발행 의도이므로 PUBLISHED 로 표시(예약칸이 실제 분기). 그 외 응답 status
  // 가 SCHEDULED(목록 등)면 PUBLISHED 로, 아니면 그대로(DRAFT|PUBLISHED).
  const segStatus: "DRAFT" | "PUBLISHED" = isScheduled
    ? "PUBLISHED"
    : d.status === "PUBLISHED"
      ? "PUBLISHED"
      : "DRAFT";
  return {
    ...base,
    title: d.title,
    slug: d.slug,
    // 선택 문자열 필드는 백엔드가 미설정 시 null 을 내려줄 수 있다(타입은 string 이지만 런타임 null).
    // controlled input(value=null 경고)·.length 접근(TypeError)이 깨지지 않도록 빈 문자열로 정규화.
    dek: d.dek ?? "",
    body: d.body ?? "",
    layout: d.layout,
    isReview,
    status: segStatus,
    schedule,
    categoryId: d.category?.id ?? null,
    tags: d.tags.map((t) => t.name),
    // 작성자명 override 프리필(M19.8) — null 이면 빈 문자열(미입력 = 계정명 폴백).
    authorName: d.authorName ?? "",
    coverImage: d.coverImage ?? "",
    coverImageAlt: d.coverImageAlt ?? "",
    // 커버 포커스 지점 프리필(M21.3) — null 이면 중앙(피커가 50/50 표시).
    coverFocusX: d.coverFocusX ?? null,
    coverFocusY: d.coverFocusY ?? null,
    metaTitle: d.metaTitle ?? "",
    metaDescription: d.metaDescription ?? "",
    ogImage: d.ogImage ?? "",
    canonicalUrl: d.canonicalUrl ?? "",
    robotsIndex: d.robotsIndex,
    review: d.review
      ? {
          subjectName: d.review.subjectName ?? "",
          overallScore: d.review.overallScore ?? "0",
          verdictTitle: d.review.verdictTitle ?? "",
          verdictSummary: d.review.verdictSummary ?? "",
          scoreBars: d.review.scoreBars ?? [],
          pros: d.review.pros ?? [],
          cons: d.review.cons ?? [],
          quickSpecs: d.review.quickSpecs ?? [],
          // 그룹 구조를 플랫 행으로 펼친다(편집 중엔 단일 평면, X-26 역변환).
          specRows: (d.review.specTable ?? []).flatMap((g) => g.rows),
        }
      : emptyReview(),
  };
}
