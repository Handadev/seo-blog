/*
 * 관리자 API DTO의 TypeScript 미러 (M6 — api-spec §3·§5).
 *
 * backend/src/main/java/com/wowinfo/web/admin/dto/ record 들과 대응한다.
 * 공개 영역 타입(lib/types.ts)과 공유 가능한 enum·하위 타입은 재수출한다.
 * 직렬화 주의(공개와 동일):
 *  - Java BigDecimal → JSON 문자열(예: "4.5"). overallScore·score 는 string.
 *  - Java OffsetDateTime → ISO-8601 문자열(UTC).
 */

import type {
  PostType,
  PostLayout,
  ScoreBar,
  QuickSpec,
  SpecGroup,
  CategoryDto,
  TagDto,
} from "@/lib/types";

// 공개 영역과 동일한 enum·하위 타입을 admin 도메인에서도 그대로 쓴다.
export type {
  PostType,
  PostStatus,
  PostLayout,
  ScoreBar,
  QuickSpec,
  SpecRow,
  SpecGroup,
  CategoryDto,
  TagDto,
} from "@/lib/types";

// ── 인증 / 사용자 ─────────────────────────────────────────────

/** 사용자 역할 (security-spec §3). 사이드바 "관리" 그룹은 SUPER_ADMIN 만 노출. */
export type AdminRole = "SUPER_ADMIN" | "EDITOR";

/** 인증된 사용자 (api-spec §3.3·§5 / AdminUserDto). */
export interface AdminUser {
  id: number;
  username: string;
  role: AdminRole;
  displayName: string;
  /** OTP 등록 완료 여부. */
  otpEnabled: boolean;
  /** 자주 쓰는 작성자 필명 목록(M25) — 에디터 작성자명 콤보박스 제안용. */
  penNames: string[];
}

/** POST /api/admin/auth/login 응답 (api-spec §3.2). */
export interface LoginResult {
  /** 항상 true(1차 통과 시 OTP 단계로). */
  otpPending: boolean;
  /** true면 OTP 미등록 → /otp/setup 선행 필요. */
  setupRequired: boolean;
}

/** POST /api/admin/auth/otp/setup 응답 (api-spec §3 / OtpSetupDto). */
export interface OtpSetupResult {
  /** base32 시크릿(수동 입력용). */
  secret: string;
  /** otpauth:// URI — QR 생성용. */
  provisioningUri: string;
}

/** POST /api/admin/auth/otp / refresh 응답 — 인증 완료 후 사용자. */
export interface AuthSession {
  user: AdminUser;
}

// ── me (프로필) ───────────────────────────────────────────────

/** PUT /api/admin/me 요청 (api-spec §5 / MeUpdateRequest). */
export interface MeUpdateRequest {
  displayName?: string;
  bio?: string;
  avatar?: string;
}

/** PUT /api/admin/me/password 요청 (204; 타세션 로그아웃 + 재발급). */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// ── posts ─────────────────────────────────────────────────────

/** 목록 status 필터 — ALL 포함(공개 PostStatus 와 별개). */
export type AdminPostStatusFilter =
  | "ALL"
  | "PUBLISHED"
  | "DRAFT"
  | "SCHEDULED";

/** 관리자 글 목록 정렬 (api-spec §5). */
export type AdminPostSort = "latest" | "published" | "views" | "title";

/**
 * 관리자 글 상태 — **읽기(목록·상세 응답)** 용. 백엔드는 예약 발행 글을 SCHEDULED 로
 * 내려줄 수 있으므로 세 값 모두 포함한다. 쓰기에는 PostWriteStatus 를 쓴다.
 */
export type AdminPostStatus = "PUBLISHED" | "DRAFT" | "SCHEDULED";

/**
 * 글 생성/수정 요청 status — **쓰기 전용**. 백엔드 write 는 DRAFT|PUBLISHED 만 허용한다
 * (SCHEDULED 는 publishedAt(미래)로 표현 → 백엔드가 파생 상태로 전환). SCHEDULED 를
 * 보내면 422 가 나므로 타입에서 배제한다. (team-verify CRITICAL 정합)
 */
export type PostWriteStatus = "DRAFT" | "PUBLISHED";

/** GET /api/admin/posts 쿼리 파라미터. */
export interface AdminPostListParams {
  status?: AdminPostStatusFilter;
  type?: PostType;
  category?: string;
  /** 제목 검색어. */
  q?: string;
  sort?: AdminPostSort;
  /** 0-base. */
  page?: number;
  /** 기본 20, 최대 50(서버 클램프). */
  size?: number;
}

/** 관리자 목록 행 요약 (api-spec §5 / AdminPostSummary). */
export interface AdminPostSummary {
  id: number;
  slug: string;
  type: PostType;
  status: AdminPostStatus;
  layout: PostLayout;
  title: string;
  category: CategoryDto;
  coverImage: string;
  viewCount: number;
  /** ISO-8601 UTC, nullable(DRAFT 미발행). */
  publishedAt: string | null;
  /** ISO-8601 UTC. */
  updatedAt: string;
  /** type=REVIEW 일 때만(BigDecimal → string), 그 외 null. */
  overallScore: string | null;
}

/**
 * 편집 로드용 글 상세 (api-spec §5 / AdminPostDetail).
 * 공개 PostDetail 과 달리 status/layout 등 운영 필드 + 미발행 상태도 노출.
 * tags 는 편집을 위해 TagDto 배열로 전달된다.
 */
export interface AdminPostDetail {
  id: number;
  slug: string;
  type: PostType;
  status: AdminPostStatus;
  layout: PostLayout;
  title: string;
  dek: string;
  body: string;
  category: CategoryDto;
  tags: TagDto[];
  /** 글별 작성자명 override(M19.8) — null 이면 계정 display_name 폴백. 에디터 프리필용. */
  authorName: string | null;
  coverImage: string;
  coverImageAlt: string;
  /** 커버 포커스 지점 X(0~100 정수, M21.3) — null 이면 중앙(50). */
  coverFocusX: number | null;
  /** 커버 포커스 지점 Y(0~100 정수, M21.3) — null 이면 중앙(50). */
  coverFocusY: number | null;
  /** ISO-8601 UTC, nullable. */
  publishedAt: string | null;
  /** ISO-8601 UTC. */
  updatedAt: string;
  metaTitle: string;
  metaDescription: string;
  ogImage: string;
  canonicalUrl: string;
  robotsIndex: boolean;
  /** type=REVIEW 일 때만, 아니면 null. */
  review: AdminReviewDetail | null;
}

/** 리뷰 상세 입력/출력 (api-spec §5 / ReviewDetailRequest). */
export interface AdminReviewDetail {
  /** 0~5(0.5 단위) BigDecimal → string. */
  overallScore: string;
  subjectName?: string | null;
  verdictTitle?: string;
  verdictSummary?: string;
  scoreBars: ScoreBar[];
  pros: string[];
  cons: string[];
  quickSpecs: QuickSpec[];
  specTable: SpecGroup[];
}

/**
 * 글 생성/수정 요청 (api-spec §5 / PostCreateRequest·PostUpdateRequest).
 * create·update 공통 본문. slug 미지정 시 백엔드가 title 기반 생성.
 * tagIds(기존 태그) 또는 tagNames(신규 포함) 중 택1.
 */
export interface PostWriteRequest {
  type: PostType;
  slug?: string;
  categoryId: number;
  title: string;
  dek?: string;
  body?: string;
  /** 글별 작성자명 override(M19.8) — ≤60자. 미입력 시 null(계정 display_name 폴백). */
  authorName?: string | null;
  /** 쓰기는 DRAFT|PUBLISHED 만. 예약 발행은 status=DRAFT(또는 미지정) + 미래 publishedAt. */
  status?: PostWriteStatus;
  layout?: PostLayout;
  coverImage?: string;
  coverImageAlt?: string;
  /** 커버 포커스 지점 X(0~100 정수, M21.3) — null=중앙(50). */
  coverFocusX?: number | null;
  /** 커버 포커스 지점 Y(0~100 정수, M21.3) — null=중앙(50). */
  coverFocusY?: number | null;
  tagIds?: number[];
  tagNames?: string[];
  /** ISO-8601 UTC — 예약 발행 시각(미래값이면 백엔드가 SCHEDULED 로 파생). */
  publishedAt?: string;
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: string;
  canonicalUrl?: string;
  robotsIndex?: boolean;
  /** type=REVIEW 일 때만. */
  review?: AdminReviewDetail;
}

/** POST /api/admin/posts 응답 (201 + Location). */
export interface PostCreateResult {
  id: number;
  slug: string;
}

/** GET /api/admin/posts/slug-check 응답. */
export interface SlugCheckResult {
  available: boolean;
  /** 충돌 시 추천 slug, 가용 시 null. */
  suggestion: string | null;
}

/** GET /api/admin/dashboard/stats 응답. */
export interface DashboardStats {
  posts: number;
  published: number;
  drafts: number;
  totalViews: number;
}

/** POST /api/admin/posts/{id}/preview-token 응답. */
export interface PreviewTokenResult {
  token: string;
  /** ISO-8601 UTC. */
  expiresAt: string;
}

// ── upload / media (M13) ──────────────────────────────────────

/** 저장 포맷 개별 override(M11·M13-D4). "auto" = 사이트 설정 기본값(미전송). */
export type ImageFormat = "auto" | "webp" | "avif" | "original";

/**
 * POST /api/admin/upload 응답 (api-spec §5 / UploadResult).
 * M13: 영구 media 레코드 식별·메타(id·filename·format·sizeBytes·createdAt) 포함 —
 * 업로드 직후 라이브러리 목록에 prepend 할 수 있도록 MediaItem 과 동형으로 확장.
 */
export interface UploadResult {
  /** media 레코드 id(M13 — 라이브러리 추적·삭제). */
  id: number;
  url: string;
  variants: {
    thumb: string;
    body: string;
    large: string;
  };
  width: number;
  height: number;
  alt: string;
  /** 원본/표시 파일명(D8). */
  filename: string;
  /** 실제 저장 포맷("webp"|"avif"|"original" — auto 는 서버가 해석). */
  format: string;
  /** 저장 바이트 수. */
  sizeBytes: number;
  /** ISO-8601 UTC. */
  createdAt: string;
}

/** 라이브러리 미디어 레코드 (GET /api/admin/media item). */
export interface MediaItem {
  id: number;
  url: string;
  variants: {
    thumb: string;
    body: string;
    large: string;
  };
  alt: string;
  width: number;
  height: number;
  /** 저장 포맷("webp"|"avif"|"original"). */
  format: string;
  sizeBytes: number;
  filename: string;
  /** ISO-8601 UTC. */
  createdAt: string;
  /** 북마크(즐겨찾기) 여부 — 사이트 공용(M17-D1). */
  bookmarked: boolean;
}

/** GET /api/admin/media 응답 — 페이징(최신순). */
export interface MediaListResponse {
  items: MediaItem[];
  page: number;
  size: number;
  total: number;
  hasMore: boolean;
}

/** 미디어 목록 정렬 (M24) — 최신·오래된·이름·용량. 기본 new(최신순). */
export type MediaSort = "new" | "old" | "name" | "size";

/** 미디어 포맷 필터 (M24) — 저장 포맷별 필터. */
export type MediaFormatFilter = "webp" | "avif" | "original";

/** GET /api/admin/media 쿼리 파라미터. */
export interface MediaListParams {
  /** 0-base. */
  page?: number;
  /** 기본 24. */
  size?: number;
  /** 파일명·alt 부분일치 검색어. */
  q?: string;
  /** true 면 북마크된 미디어만(M17). */
  bookmarked?: boolean;
  /** 정렬(M24) — 기본 new. */
  sort?: MediaSort;
  /** 저장 포맷 필터(M24) — 미지정 시 전체. */
  format?: MediaFormatFilter;
}

/** PATCH /api/admin/media/{id}/alt 응답 (M24). */
export interface MediaAltResult {
  id: number;
  alt: string;
}

/** GET /api/admin/media/stats 응답 (M24) — 전체 개수·총 용량(base 합산). */
export interface MediaStats {
  /** 전체 미디어 레코드 수. */
  totalCount: number;
  /** base 변환본 size_bytes 합산(변형 미포함). */
  totalBytes: number;
}

/** PATCH /api/admin/media/{id}/bookmark 응답 (M17). */
export interface MediaBookmarkResult {
  id: number;
  bookmarked: boolean;
}

// ── media GC (M14 — orphan 정리) ──────────────────────────────

/** GC 리포트 샘플 레코드(미참조 media 레코드 일부 미리보기). */
export interface MediaGcSampleRecord {
  id: number;
  url: string;
  filename: string;
  sizeBytes: number;
  /** ISO-8601 UTC. */
  createdAt: string;
}

/**
 * POST /api/admin/media/gc 응답 (M14 — SUPER_ADMIN).
 * dryRun=true 면 후보 집계·샘플만(deleted* 는 0), false 면 실삭제 결과(deleted*·freedBytes).
 * retentionDays 이내 최근 업로드는 skippedRecent 로 자동 보호된다.
 */
export interface MediaGcReport {
  dryRun: boolean;
  /** 보존기간(일) — 이 기간 이내 업로드는 정리 대상에서 제외. */
  retentionDays: number;
  /** 본문·설정 스캔으로 산출한 참조 URL 수. */
  referencedUrlCount: number;
  /** 어디에도 참조되지 않는 media 레코드 수. */
  unreferencedRecords: number;
  /** media 레코드 없는 순수 orphan 디스크 파일 수. */
  orphanFiles: number;
  /** 보존기간 이내라 제외된 수. */
  skippedRecent: number;
  /** 실제 삭제된 레코드 수(dryRun 이면 0). */
  deletedRecords: number;
  /** 실제 삭제된 파일 수(dryRun 이면 0). */
  deletedFiles: number;
  /** 확보된 바이트 수(dryRun 이면 0). */
  freedBytes: number;
  /** 미참조 레코드 샘플(미리보기). */
  sampleRecords: MediaGcSampleRecord[];
  /** 순수 orphan 파일 경로 샘플. */
  sampleOrphanFiles: string[];
}

// ── 에러 ──────────────────────────────────────────────────────

/** 표준 에러 코드 (api-spec §1.5). */
export type AdminErrorCode =
  | "VALIDATION_FAILED"
  | "UNAUTHENTICATED"
  | "OTP_REQUIRED"
  | "OTP_INVALID"
  | "FORBIDDEN"
  | "CSRF_FAILED"
  | "POST_NOT_FOUND"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "RATE_LIMITED"
  | (string & {});

/** 에러 응답 본문 (api-spec §1.5 / {error:{code,message,fields?}}). */
export interface AdminErrorBody {
  error: {
    code: AdminErrorCode;
    message: string;
    /** 필드별 검증 메시지(VALIDATION_FAILED). */
    fields?: Record<string, string>;
  };
}
