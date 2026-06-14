/*
 * JSON-LD 구조화 데이터 빌더 (M4 — T4.2, seo-rendering §4).
 *
 * schema.org 객체를 서버 렌더로 <script type="application/ld+json"> 삽입한다.
 * 규칙(§4 머리말·구현 팁):
 *  - 누락 필드는 키 자체를 생략(빈 값 출력 금지 — 리치 결과 검증 실패 방지) → pruneUndefined.
 *  - XSS 방지: JSON.stringify 후 `<` → `<` 이스케이프(jsonLdScript).
 *  - score/overallScore 는 string(BigDecimal) → ratingValue 는 Number() 변환.
 *  - 클라이언트 주입 금지(크롤러 가시성) — 호출은 서버 컴포넌트에서만.
 */
import { OG_DEFAULT, SITE_URL, absoluteUrl, logoUrlOf } from "@/lib/site";
import type { PublicBranding } from "@/lib/types";

/** JSON-LD 노드(임의 키). */
type LdNode = Record<string, unknown>;

/**
 * Organization 노드 — 발행처(Article/Review publisher 와 동일 형태).
 * M9: 브랜드명·로고를 settings.branding 에서 파생(빌드 상수 제거).
 */
function organizationNode(branding: PublicBranding): LdNode {
  return {
    "@type": "Organization",
    name: branding.nameKo,
    url: `${SITE_URL}/`,
    logo: { "@type": "ImageObject", url: logoUrlOf(branding) },
  };
}

/**
 * undefined·null·"" 값을 가진 키를 재귀적으로 제거한다(배열 요소도 정리).
 * 0·false 는 유효 값이라 보존. 빈 객체/배열도 키 채로 떨군다.
 */
function pruneUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    const arr = value
      .map((v) => pruneUndefined(v))
      .filter((v) => v !== undefined);
    return arr as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: LdNode = {};
    for (const [k, v] of Object.entries(value as LdNode)) {
      if (v === undefined || v === null || v === "") continue;
      const pruned = pruneUndefined(v);
      if (
        pruned === undefined ||
        (Array.isArray(pruned) && pruned.length === 0) ||
        (typeof pruned === "object" &&
          !Array.isArray(pruned) &&
          Object.keys(pruned as LdNode).length === 0)
      ) {
        continue;
      }
      out[k] = pruned;
    }
    return out as unknown as T;
  }
  return value;
}

/**
 * JSON-LD 객체(또는 배열)를 <script> 본문 문자열로 직렬화한다.
 * `<`/`>`/`&` 를 유니코드 이스케이프해 스크립트 조기 종료·XSS 를 막는다.
 */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(pruneUndefined(data))
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

// ── Article / NewsArticle (§4.1, D-1) ─────────────────────────

export interface ArticleLdInput {
  slug: string;
  title: string;
  metaTitle: string;
  /** og_image → cover_image (절대 URL 권장; 상대면 absoluteUrl 처리). */
  ogImage: string;
  coverImage: string;
  publishedAt: string;
  updatedAt: string;
  authorName: string;
  categoryName: string;
  canonicalUrl: string;
  /** 발행처 브랜드 — M9 동적(publisher Organization 파생). */
  branding: PublicBranding;
}

/** og_image → cover_image → OG_DEFAULT 폴백 후 절대 URL 로(메타 og:image 폴백과 일관). */
function articleImage(ogImg: string, coverImg: string): string {
  const src = ogImg || coverImg || OG_DEFAULT;
  return src.startsWith("http") ? src : absoluteUrl(src);
}

export function buildArticleLd(p: ArticleLdInput): LdNode {
  const id = p.canonicalUrl || `${SITE_URL}/posts/${p.slug}`;
  const image = articleImage(p.ogImage, p.coverImage);
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    mainEntityOfPage: { "@type": "WebPage", "@id": id },
    headline: p.metaTitle || p.title,
    image: [image],
    datePublished: p.publishedAt,
    dateModified: p.updatedAt || p.publishedAt,
    author: { "@type": "Person", name: p.authorName },
    publisher: organizationNode(p.branding),
    articleSection: p.categoryName,
  };
}

// ── Review + Rating (§4.2, ★ 리치 스니펫) ──────────────────────

export interface ReviewLdInput {
  title: string;
  /** review_detail.subject_name → title 폴백(D-2/X-5). */
  subjectName: string;
  /** review_detail.overall_score(string) → ratingValue(Number). */
  overallScore: string;
  verdictTitle: string;
  verdictSummary: string;
  authorName: string;
  publishedAt: string;
  /** 발행처 브랜드 — M9 동적(publisher Organization 파생). */
  branding: PublicBranding;
}

export function buildReviewLd(p: ReviewLdInput): LdNode {
  const rating = Number(p.overallScore);
  return {
    "@context": "https://schema.org",
    "@type": "Review",
    itemReviewed: {
      "@type": "Product",
      name: p.subjectName || p.title,
    },
    reviewRating: {
      "@type": "Rating",
      ratingValue: Number.isFinite(rating) ? rating : undefined,
      bestRating: 5,
      worstRating: 0,
    },
    name: p.verdictTitle,
    reviewBody: p.verdictSummary,
    author: { "@type": "Person", name: p.authorName },
    datePublished: p.publishedAt,
    publisher: organizationNode(p.branding),
  };
}

// ── BreadcrumbList (§4.3, 모든 상세 공통) ──────────────────────

export interface BreadcrumbItem {
  name: string;
  /** 절대 URL. 마지막(현재 글)은 생략 가능. */
  item?: string;
}

/** 홈 › 카테고리 › 글 ListItem. item 없는 마지막 항목도 position 유지. */
export function buildBreadcrumbLd(items: BreadcrumbItem[]): LdNode {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.item,
    })),
  };
}

// ── WebSite · Organization (§4.4, 루트 공통) ───────────────────

/**
 * WebSite 노드 + SearchAction(sitelinks 검색창, §4.4).
 *
 * M4-2 에서는 /search 라우트가 없어 SearchAction 을 뺐으나(크롤 차단 URL 광고 모순),
 * M5 에서 /search 라우트가 구현되며 재추가한다. target.urlTemplate 은 헤더 검색폼
 * action=/search 와 동일 경로다. /search 자체는 noindex,follow(thin content)지만,
 * SearchAction 은 사용자가 입력한 쿼리로 결과 페이지를 여는 '동작'을 기술할 뿐
 * 해당 URL 의 색인을 요구하지 않으므로 모순이 아니다(Google sitelinks searchbox).
 */
export function buildWebsiteLd(branding: PublicBranding): LdNode {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: branding.nameKo,
    url: `${SITE_URL}/`,
    // M5: /search 구현으로 재추가 — query-input 의 {query} 가 urlTemplate 에 치환된다.
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/search?q={query}`,
      },
      "query-input": "required name=query",
    },
  };
}

/** Organization — 발행처(Article/Review publisher 와 동일 형태). M9: branding 파생. */
export function buildOrganizationLd(branding: PublicBranding): LdNode {
  return {
    "@context": "https://schema.org",
    ...organizationNode(branding),
  };
}
