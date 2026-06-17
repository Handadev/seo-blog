/*
 * 에디터 폼 상태 타입 (M6 — T6.20).
 *
 * 서버 DTO(PostWriteRequest·AdminReviewDetail)와 거의 같지만, 폼 편집 편의를 위해
 * 일부를 평탄화한다(예: 스펙표는 편집 중 플랫 키-값 배열로 다루고 저장 시 단일 그룹으로 래핑 — X-26).
 */
import type { ScoreBar, QuickSpec, PostLayout } from "@/lib/types";
import type { PostWriteStatus } from "@/lib/admin";

/** 리뷰 폼 상태 — 편집 중 형태. specTable 은 플랫 행(SpecRow 동형)로 보관. */
export interface ReviewFormState {
  subjectName: string;
  /** "4.5" 등 문자열(BigDecimal 미러). */
  overallScore: string;
  verdictTitle: string;
  verdictSummary: string;
  scoreBars: ScoreBar[];
  pros: string[];
  cons: string[];
  quickSpecs: QuickSpec[];
  /** 편집 중엔 그룹 없이 플랫 키-값. 저장 시 [{group:"",rows}] 단일 그룹으로 래핑(X-26). */
  specRows: QuickSpec[];
}

/**
 * 글 에디터 전체 폼 상태 — UI 가 직접 바인딩하는 형태.
 * 저장 시 PostWriteRequest 로 매핑(buildWriteRequest): isReview→type, schedule(KST)→publishedAt(UTC),
 * specRows→specTable 단일 그룹 래핑, tags→tagNames 등.
 */
export interface PostFormState {
  title: string;
  slug: string;
  dek: string;
  /** TipTap getHTML() 산출 본문. */
  body: string;
  layout: PostLayout;
  /** 리뷰 토글 — true 면 type=REVIEW. */
  isReview: boolean;
  /** 발행 상태 seg(PUBLISHED/DRAFT) — 폼은 SCHEDULED 를 보관하지 않는다(예약은 schedule 로 분기). */
  status: PostWriteStatus;
  /** 예약 발행 datetime-local(KST 벽시계, "") — 미래면 예약. */
  schedule: string;
  categoryId: number | null;
  tags: string[];
  /** 이 글 작성자명 override(M19.8) — 미입력("")이면 계정 display_name 폴백(저장 시 null). */
  authorName: string;
  coverImage: string;
  coverImageAlt: string;
  /** 커버 포커스 지점 X(0~100 정수, M21.3) — null=중앙(50). object-position 가로. */
  coverFocusX: number | null;
  /** 커버 포커스 지점 Y(0~100 정수, M21.3) — null=중앙(50). object-position 세로. */
  coverFocusY: number | null;
  // SEO
  metaTitle: string;
  metaDescription: string;
  ogImage: string;
  canonicalUrl: string;
  robotsIndex: boolean;
  // 리뷰
  review: ReviewFormState;
}

/** 신규 글 기본 폼 상태. */
export function emptyForm(): PostFormState {
  return {
    title: "",
    slug: "",
    dek: "",
    body: "",
    layout: "STANDARD",
    isReview: false,
    status: "DRAFT",
    schedule: "",
    categoryId: null,
    tags: [],
    authorName: "",
    coverImage: "",
    coverImageAlt: "",
    coverFocusX: null,
    coverFocusY: null,
    metaTitle: "",
    metaDescription: "",
    ogImage: "",
    canonicalUrl: "",
    robotsIndex: true,
    review: emptyReview(),
  };
}

/** 비어있는 리뷰 폼 초기값. */
export function emptyReview(): ReviewFormState {
  return {
    subjectName: "",
    overallScore: "0",
    verdictTitle: "",
    verdictSummary: "",
    scoreBars: [],
    pros: [],
    cons: [],
    quickSpecs: [],
    specRows: [],
  };
}
