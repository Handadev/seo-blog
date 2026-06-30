/*
 * M2 공개 읽기 API DTO의 TypeScript 미러 (api-spec §2·§4).
 *
 * backend/src/main/java/com/wowinfo/web/dto/ 의 record 들과 1:1 대응한다.
 * 직렬화 주의:
 *  - Java BigDecimal → JSON 문자열(예: "4.5"). overallScore·score 는 string.
 *  - Java OffsetDateTime → ISO-8601 문자열(UTC). publishedAt·updatedAt 은 string.
 *  - record 의 nullable 파라미터(javadoc 명시)만 `| null` 로 둔다. List 는 기본 [] 라 항상 배열.
 */

/** PostType enum (REVIEW 면 별점·리뷰 상세 동반). */
export type PostType = "ARTICLE" | "REVIEW";
/** PostStatus enum — 공개 응답은 PUBLISHED 만(프리뷰 예외). */
export type PostStatus = "DRAFT" | "PUBLISHED";
/** PostLayout enum — STANDARD(기본)·SINGLE(전폭). */
export type PostLayout = "STANDARD" | "SINGLE";

/** Category 응답 (api-spec §2.4 / CategoryDto). */
export interface CategoryDto {
  id: number;
  slug: string;
  name: string;
  /** oklch 등 CSS 색상 — catColors 의 단일 소스(X-2). */
  color: string;
  sortOrder: number;
  /** nullable — 미입력 시 프론트 기본문 폴백(X-22). */
  description: string | null;
  /** 서브탭 큐레이션 태그 slug 배열, 기본 []. (X-23) */
  subTags: string[];
  /**
   * 카테고리별 공개 레이아웃 블록(M20.2). 홈빌더와 동일한 HomeLayoutBlock 형태.
   * 빈 배열([])이면 현행 기본 렌더(글 그리드·서브탭·사이드바). 비어있지 않으면
   * 홈처럼 블록을 순서대로 렌더하되, 블록 opts.category 미지정 시 이 카테고리 slug 를 주입한다.
   */
  layout: HomeLayoutBlock[];
}

/** Tag 응답 (api-spec §2.5 / TagDto). */
export interface TagDto {
  id: number;
  slug: string;
  name: string;
}

/** 인기 태그 응답 (api-spec §4.9 / TagWithCountDto). postCount 는 primitive long → 항상 존재. */
export interface TagWithCountDto extends TagDto {
  postCount: number;
}

/** 작성자 공개 프로필 (api-spec §2.2.1 / AuthorPublicDto). */
export interface AuthorPublicDto {
  id: number;
  displayName: string;
  bio: string;
  avatar: string;
}

/** review_detail.score_bars 요소 (data-model §6.1 / ScoreBar). score 는 BigDecimal → string. */
export interface ScoreBar {
  label: string;
  /** 0~5(0.5 단위)의 문자열. 막대 길이는 score/5*100 으로 프론트 파생. */
  score: string;
}

/** review_detail.quick_specs 요소 (data-model §6.3 / QuickSpec, = api-spec KeyValue). */
export interface QuickSpec {
  label: string;
  value: string;
}

/** spec_table 그룹 내 행 (data-model §6.4 / SpecRow). */
export interface SpecRow {
  label: string;
  value: string;
}

/** spec_table 요소 — 그룹 → 행 2단 (data-model §6.4 / SpecGroup). group="" 허용. */
export interface SpecGroup {
  group: string;
  rows: SpecRow[];
}

/** ReviewDetail 응답 (api-spec §2.3 / ReviewDetailDto) — type=REVIEW 상세에만 포함. */
export interface ReviewDetailDto {
  /** 0~5(0.5 단위) BigDecimal → string. JSON-LD ratingValue. */
  overallScore: string;
  /** nullable — 미입력 시 프론트가 title 폴백. */
  subjectName: string | null;
  verdictTitle: string;
  verdictSummary: string;
  /** 기본 []. */
  scoreBars: ScoreBar[];
  /** 기본 []. */
  pros: string[];
  /** 기본 []. */
  cons: string[];
  /** 기본 [](KeyValue = QuickSpec). */
  quickSpecs: QuickSpec[];
  /** 그룹→행 2단, 기본 []. */
  specTable: SpecGroup[];
}

/**
 * 목록 카드용 글 요약 (api-spec §2.1 / PostSummary).
 * 본문·SEO 필드는 미포함(목록 경량화).
 */
export interface PostSummary {
  id: number;
  slug: string;
  type: PostType;
  title: string;
  dek: string;
  category: CategoryDto;
  coverImage: string;
  coverImageAlt: string;
  /** 커버 포커스 지점 X(0~100%, M21.3) — null 이면 중앙(50). */
  coverFocusX: number | null;
  /** 커버 포커스 지점 Y(0~100%, M21.3) — null 이면 중앙(50). */
  coverFocusY: number | null;
  readMinutes: number;
  /** 영속분 스냅샷(표시 버퍼 가산은 M5). */
  viewCount: number;
  /** ISO-8601 UTC 문자열. */
  publishedAt: string;
  /** type=REVIEW 일 때만 채워짐(BigDecimal → string), 그 외 null. */
  overallScore: string | null;
}

/**
 * 글 상세 (api-spec §2.2 / PostDetail) — GET /api/posts/{slug}. type 으로 렌더 분기.
 * PostSummary 와 필드를 공유하지만 record 가 독립이라 명시적으로 모두 나열한다.
 */
export interface PostDetail {
  id: number;
  slug: string;
  type: PostType;
  status: PostStatus;
  layout: PostLayout;
  title: string;
  dek: string;
  body: string;
  coverImage: string;
  coverImageAlt: string;
  /** 커버 포커스 지점 X(0~100%, M21.3) — null 이면 중앙(50). object-position 가로. */
  coverFocusX: number | null;
  /** 커버 포커스 지점 Y(0~100%, M21.3) — null 이면 중앙(50). object-position 세로. */
  coverFocusY: number | null;
  category: CategoryDto;
  tags: TagDto[];
  author: AuthorPublicDto;
  /** 글별 작성자명 override(M19.8) — null 이면 author.displayName 사용. */
  authorName: string | null;
  readMinutes: number;
  viewCount: number;
  /** ISO-8601 UTC 문자열. */
  publishedAt: string;
  /** ISO-8601 UTC 문자열. */
  updatedAt: string;
  metaTitle: string;
  metaDescription: string;
  ogImage: string;
  canonicalUrl: string;
  /** DRAFT/프리뷰에서 false 강제. */
  robotsIndex: boolean;
  /** type=REVIEW 일 때만, 아니면 null. */
  review: ReviewDetailDto | null;
}

/**
 * 홈 빌더 블록 (data-model §6.6 / HomeLayoutBlock). 7종(hero/feed/grid/category/ranking/ad/newsletter).
 * opts 는 타입별로 키가 달라 Map<String,Object> → Record<string, unknown>.
 */
export interface HomeLayoutBlock {
  type: string;
  /** false 면 공개 렌더 제외. */
  enabled: boolean;
  opts: Record<string, unknown>;
}

/** 홈 블록 구성 응답 (api-spec §2.6 / HomeLayoutDto). 순서 = 노출 순서. */
export interface HomeLayoutDto {
  blocks: HomeLayoutBlock[];
}

/** 사이트 테마 응답 (api-spec §2.7 / ThemeConfigDto) — 공개 렌더용 토큰. */
export interface ThemeConfigDto {
  preset: string;
  accent: string;
  tone: string;
  /** 0 | 8 | 14 | 20 (px). */
  radius: number;
  font: string;
  mode: string;
  /** {slug → oklch}, category.color 에서 파생(X-2). */
  catColors: Record<string, string>;
}

/** slug 리다이렉트 조회 응답 (api-spec §4.10 / RedirectResultDto). */
export interface RedirectResultDto {
  oldSlug: string;
  slug: string;
}

/**
 * 페이징 응답 래퍼 (api-spec §1.6 / PageResponse<T>).
 * page 는 0-base, size 는 클램프된 실제 적용값(기본 20, 최대 50).
 */
export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** 비페이징 목록 래퍼 — {content:[...]} (api-spec §4.5·§4.9 / ContentResponse<T>). */
export interface ContentResponse<T> {
  content: T[];
}

// ── 공개 사이트 설정 (api-spec §5.6 공개 대응 / GET /api/settings) ──

/** 소유확인 메타 항목 — metaTag 는 백엔드가 단일 <meta> 로 검증·정규화한 신뢰 문자열(X-24). */
export interface SiteVerificationEntry {
  provider: string;
  metaTag: string;
}

/** 애널리틱스 설정 — 모두 nullable(미설정 가능). excludeAdmin=true 면 관리자 세션에서 추적 미주입(X-24). */
export interface AnalyticsConfig {
  /** GA4 측정 ID(예: G-XXXX). */
  ga4: string | null;
  /** Microsoft Clarity 프로젝트 ID. */
  clarity: string | null;
  /** 관리자 세션 쿠키 보유 시 추적 스크립트 미주입. */
  excludeAdmin: boolean | null;
}

/**
 * 푸터 소셜 채널 링크 (M25) — branding.socialLinks. 각 채널 프로필 URL(http(s)://).
 * 미설정(null) 채널은 푸터에서 아이콘을 숨긴다. 운영자가 관리자 설정에서 채운다.
 */
export interface SocialLinks {
  x: string | null;
  youtube: string | null;
  instagram: string | null;
  facebook: string | null;
  threads: string | null;
  tiktok: string | null;
  naverBlog: string | null;
  kakaoChannel: string | null;
}

/**
 * 브랜드 설정 공개 미러 (M9.1 / PublicBranding) — 공개 사이트명·로고·파비콘.
 * 공개 응답이라 항상 채워져 내려오지만, fetch 실패 시 호출측이 정적 기본값으로 폴백한다.
 */
export interface PublicBranding {
  nameKo: string;
  nameEn: string | null;
  /** 사이트 기본 메타 설명(M16) — 미설정 시 호출측이 SITE_DESCRIPTION 상수로 폴백. */
  description: string | null;
  /** 홈 <title> 접미사(M24, ≤60자) — 비우면 접미사 없이 사이트명만 노출(폴백 문구 없음). */
  tagline: string | null;
  logoMode: "monogram" | "image";
  /** 1~2자 모노그램 — 미설정 시 null(호출측이 nameKo 첫 글자/기본값 폴백). */
  monogram: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  /** 공개 헤더 '리뷰' 항목 노출 여부(M22). 백엔드가 기본 true 로 정규화해 내려준다. */
  reviewNavEnabled: boolean;
  /** 공개 헤더 '리뷰' 항목 라벨(M22, ≤20자). 백엔드가 기본 "리뷰" 로 정규화해 내려준다. */
  reviewNavLabel: string;
  /** 푸터 소셜 채널 URL(M25). 미설정 시 null(채널 전부 비면 백엔드가 null 로 내려줌). */
  socialLinks: SocialLinks | null;
}

/**
 * 사업자 정보 공개 미러 (M9.2 / PublicBusinessInfo) — 푸터·법적페이지 표기.
 * 선택 필드(null)는 표기에서 생략한다.
 */
export interface PublicBusinessInfo {
  companyName: string;
  ceo: string;
  bizRegNo: string;
  mailOrderNo: string | null;
  address: string;
  email: string;
  phone: string | null;
  privacyOfficer: string | null;
}

/**
 * 공개 사이트 설정 (PublicSettingsDto) — 공개 페이지 head/body 주입용. 모두 SUPER_ADMIN 이 저장한 신뢰 값.
 * List 필드는 항상 배열([]), 스칼라(analytics·adsenseCode·adsTxt)는 미설정 시 null.
 * branding·businessInfo(M9)는 공개 응답에 항상 동반되나, 구버전·미설정 대비 nullable 로 둔다.
 */
export interface PublicSettingsDto {
  branding: PublicBranding | null;
  businessInfo: PublicBusinessInfo | null;
  siteVerification: SiteVerificationEntry[];
  analytics: AnalyticsConfig | null;
  headScripts: string[];
  bodyScripts: string[];
  adsenseCode: string | null;
  adsTxt: string | null;
  /** robots.txt 본문(raw) — 공개 /robots.txt route 가 소비. 미설정 시 null → 기본 규칙 폴백. */
  robotsTxt: string | null;
  /** 캐시 TTL(초) — 랭킹 섬 갱신 주기로 사용(백엔드가 기본값 보장). */
  cacheConfig: CacheConfig | null;
}

/** 캐시 TTL 설정 — 콘텐츠·인기순위(초). 백엔드 cache_config(미설정 기본 60/300, 옛 동작 보존). */
export interface CacheConfig {
  postMaxAge: number;
  rankingMaxAge: number;
}

// ── 푸터 하이브리드 CMS (M20.3 / GET /api/footer·/api/pages/{slug}) ──

/** 공개 푸터 링크 — DB 메뉴 그룹 내 한 줄. href 는 내부(/p/{slug}·/category/...)·외부 모두 가능. */
export interface PublicFooterLink {
  label: string;
  href: string;
}

/** 공개 푸터 그룹 — 대분류 제목 + 링크 목록(순서는 백엔드 정렬). */
export interface PublicFooterGroup {
  title: string;
  links: PublicFooterLink[];
}

/**
 * 페이지 (GET /api/pages/{slug}) — 커스텀 페이지(/p/{slug}) + 시스템 페이지(about/terms/
 * privacy/contact/affiliate, M21.2 CMS 전환) 공통. body 는 백엔드가 토큰 치환·1차 살균한
 * 신뢰 HTML(공개 라우트가 ProseBody 로 2차 살균 후 렌더). 시스템 페이지는 기존 URL 유지.
 */
export interface PublicPage {
  slug: string;
  title: string;
  body: string;
}

/** 검색 정렬(api-spec §4.6) — relevance(ILIKE 매칭도)·latest·popular. */
export type SearchSort = "relevance" | "latest" | "popular";

/**
 * 검색 파라미터 (api-spec §4.6 / GET /api/search).
 * `q`·`tag` 중 최소 하나 필수(둘 다 없으면 백엔드 422). 응답은 PageResponse<PostSummary>.
 */
export interface SearchParams {
  /** 검색어(title·body ILIKE). */
  q?: string;
  /** 태그 slug 필터. */
  tag?: string;
  /** 정렬, 기본 relevance. */
  sort?: SearchSort;
  /** 0-base. */
  page?: number;
  /** 기본 20, 최대 50(서버 클램프). */
  size?: number;
}
