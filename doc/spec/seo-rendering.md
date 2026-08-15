# SEO · 렌더링 명세서 — 와우인포(WowInfo)

> 상위 문서: [`../base_concept.md`](../base_concept.md) (7장 발행 플로우/조회수/캐시 재검증, 8장 SEO/JSON-LD, 9장 캐싱 전략, 5장 SEO 필드, 3장 렌더링, 10.7 Core Web Vitals)
> 대상 프론트: **Next.js (App Router, TS)** / 캐시: **Cloudflare + Next.js ISR** (Redis 미사용) / 배포: Cloudflare→nginx→Next.js·WebFlux
> 이 문서는 base_concept 7·8·9·10.7장을 **라우트별 렌더링 전략·메타데이터 매핑·JSON-LD 코드·캐시 무효화 시퀀스 수준**으로 구체화한다.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.3 (X-32 반영) |
| 최종 수정 | 2026-06-12 |
| 상태 | Draft — 리뷰 필요 |
| 연관 문서 | `data-model.md`(5장 SEO 필드·review_detail), `api-spec.md`(6장), `screen-spec.md`(3·12장), `infra.md`(9·11장) — *전 문서 Draft 완료* |

---

## 0. 개정 이력

| 버전 | 일자 | 내용 | 작성 |
|---|---|---|---|
| v0.3 | 2026-06-12 | X-32(리뷰=타입): 리뷰 허브 `/reviews` 라우트 추가(매트릭스·메타·sitemap·구현 매핑) | — |
| v0.2 | 2026-06-12 | 검수 보완 — 프리뷰 토큰 계약 포인터(X-16), 웹훅 내부망 전용 명시(I-9), 카테고리 서브탭 필터 렌더링 정책(X-23) | — |
| v0.1 | 2026-06-12 | 초안 — base_concept 7·8·9·10.7장 기반 렌더링 전략·메타데이터·JSON-LD·사이트맵/robots/RSS·캐시 무효화·동적 섬·CWV | — |

---

## 1. 목적 & 범위

- **목적**: 공개 사이트의 **렌더링 방식(SSG/ISR/동적/클라이언트)**, **페이지별 메타데이터·JSON-LD**, **사이트맵/robots/RSS 산출**, **3계층 캐시와 무효화 순서**, **조회수·랭킹 동적 섬**, **Core Web Vitals**를 구현 가능한 수준으로 확정한다.
- **범위(In)**: 공개 라우트(`/`, `/category/[slug]`, `/posts/[slug]`, `/tag/[slug]`, `/search`), SEO 산출물(sitemap/robots/RSS), `/admin/*`의 렌더링·색인 차단 정책, 캐시 무효화 webhook·purge.
- **범위 외(Out)**: 백엔드 API 스키마(→`api-spec.md`), 인증·HTML 살균 구현(→`security-spec.md`), nginx·Cloudflare 설정 실값(→`infra.md`). 본 문서는 **프론트 렌더링 계약**에 집중.
- **SSOT**: base_concept이 단일 진실 원천. 충돌 시 base_concept 갱신 동반.

---

## 2. 렌더링 전략 매트릭스

base_concept 3장(기사·목록=ISR, 관리·검색·조회수=동적) + 9장(캐시 계층)을 라우트 단위로 확정. **revalidate 트리거**는 `on-demand`(발행/수정/삭제·홈/테마 저장 webhook, 9.2)와 `시간기반`(ISR `revalidate` 초)으로 구분.

| 라우트 | 렌더링 방식 | 데이터 소스(API) | revalidate 트리거 | Cloudflare 엣지 캐시 | robots |
|---|---|---|---|---|---|
| `/` (홈) | **ISR** | `/api/home-layout`, `/api/posts`(블록별), `/api/theme` | **on-demand**(글 발행·`home_layout`·`theme_config` 저장) **+ 시간기반 5~10분**(랭킹 블록) | ✅ 캐시 | index |
| `/category/[slug]` | **ISR** | `/api/posts?category=` | on-demand(발행/수정/삭제) + 시간기반 fallback | ✅ 캐시 | index |
| `/reviews` (리뷰 허브, X-32) | **ISR** | `/api/posts?type=REVIEW` | on-demand(리뷰 발행/수정/삭제) + 시간기반 fallback | ✅ 캐시 | index |
| `/posts/[slug]` (STANDARD) | **ISR** | `/api/posts/{slug}`(+관련기사 서버렌더) | on-demand(해당 글 발행/수정/삭제) | ✅ 캐시 | `robots_index`(DRAFT=noindex) |
| `/posts/[slug]` (SINGLE) | **ISR** | `/api/posts/{slug}` | 동상(STANDARD와 동일, 레이아웃만 분기) | ✅ 캐시 | `robots_index` |
| └ **조회수 위젯**(동적 섬) | **클라이언트** | `POST /api/posts/{slug}/view` | 캐시 안 함(매 방문 fetch) | ❌ 제외 | — |
| `/tag/[slug]` | **ISR** | `/api/posts?tag=` | on-demand(발행/수정/삭제) + 시간기반 fallback | ✅ 캐시 | **noindex**(thin content) |
| `/search` | **동적**(SSR, `no-store`) | `/api/search?q=&tag=` | 캐시 안 함 | ❌ 제외 | noindex(권장, [D-3](#9-미결-결정-open-questions)) |
| `/admin/*` | **동적**(클라이언트 라우트 그룹) | `/api/admin/**`(인증) | 캐시 안 함 | ❌ 제외 | **noindex** + robots.txt Disallow |
| `/sitemap.xml` (또는 `/sitemap/[id].xml`) | **동적 route**(`sitemap.ts` 파일 규약, 시간기반 재생성) | `/api/posts`, `/api/categories`, 태그 | 시간기반(예: 1h) + 발행 webhook 시 purge | ✅ 짧게 캐시 | — |
| `/robots.txt` | **정적 route**(`robots.ts` 파일 규약) | (고정 + sitemap URL) | 사실상 고정 | ✅ 캐시 | — |
| `/rss.xml` | **동적 route handler**(시간기반) | `/api/posts?sort=latest` | 시간기반(예: 30~60분) + 발행 webhook purge | ✅ 짧게 캐시 | — |
| `/ads.txt` | **정적/route**(`site_setting.ads_txt`, 14장) | `/api/...`(설정) | 설정 변경 시 | ✅ 캐시 | — |
| 법적 페이지(개인정보·쿠키) | **SSG**(정적) | 정적 콘텐츠 | 빌드/배포 시 | ✅ 캐시 | index |

> **요지**: 공개 읽기 페이지는 전부 ISR(SEO·속도) + 발행 webhook으로 즉시 갱신. **검색·조회수·관리자**만 동적/클라이언트. 홈·관련기사처럼 "발행 때만 변하는 것"은 캐시에 포함, "조회수처럼 매 방문 변하는 것"만 캐시에서 제외(7.5·9.3).

> 카테고리 **서브탭 필터 뷰**(`/category/[slug]?tag=`, X-23)는 쿼리 조합이라 **동적 렌더**(기본 "전체" 뷰만 ISR). `canonical`은 기본 카테고리 URL로 지정해 쿼리 조합 색인을 방지한다.

> **🛠 M3 구현 보완 (결정 M3-1)**: 위 표는 카테고리·리뷰허브·태그를 ISR로 적었으나, **페이지네이션·필터 탭이 `searchParams`를 읽는 한 Next 16에서는 기본 뷰까지 동적 렌더**가 된다(정적 쉘 분리 = PPR `cacheComponents`는 `lib/api.ts` 태그 캐싱·M6 `revalidateTag`와 충돌해 보류). 따라서 M3에서는 이 3종을 **동적 렌더 + Suspense 격리(PPR-ready) + `.catch` graceful fallback**으로 구현했다. NFR-8(읽기 가용성)은 **백엔드 down 시 500이 아닌 200 빈 상태 서빙**(실측)으로 충족하고, 데이터 fetch는 5분 캐싱한다. **홈·글상세는 표대로 ISR 캐시 서빙 유지**. 진짜 정적 쉘(PPR) 전환은 별도 캐싱 아키텍처 마일스톤으로 이연(doc/spec/README.md 구현 단계 결정 M3-1).

---

## 3. 페이지별 메타데이터 (`generateMetadata`)

base_concept 8.1을 구체화. 각 페이지는 App Router의 `generateMetadata`(또는 정적 `metadata`)로 출력. **폴백 규칙**: `meta_title → title`, `meta_description → dek`, `og_image → cover_image → 사이트 기본 OG(1200×630)`.

### 3.1 페이지별 규칙

| 페이지 | `<title>` | description | canonical | robots | OG/트위터 |
|---|---|---|---|---|---|
| 홈 `/` | `사이트명 — 슬로건` | 사이트 소개 | `https://도메인/` | index, follow | `og:type=website`, 기본 OG 이미지 |
| 카테고리 `/category/[slug]` | `카테고리명 — 사이트명` | 카테고리 설명(없으면 기본문) | `.../category/[slug]` | index, follow | `website`, 기본 OG |
| 리뷰 허브 `/reviews`(X-32) | `리뷰 — 사이트명` | 리뷰 소개 기본문 | `.../reviews`(`?category=` 필터 뷰도 동일) | index, follow | `website`, 기본 OG |
| 기사 `/posts/[slug]`(ARTICLE) | `meta_title → title` | `meta_description → dek` | `canonical_url → 자기 URL` | `robots_index`(DRAFT=noindex) | `og:type=article` + article:* |
| 리뷰 `/posts/[slug]`(REVIEW) | `meta_title → title` | `meta_description → dek` | `canonical_url → 자기 URL` | `robots_index` | `og:type=article` + article:* |
| 태그 `/tag/[slug]` | `#태그명 — 사이트명` | —(또는 기본문) | `.../tag/[slug]`(`?page=` 뷰도 동일) | **큐레이션 태그면 index, 그 외 noindex** — 둘 다 follow(D-4″) | `website`, 기본 OG |
| 검색 `/search` | `검색 — 사이트명` | — | `.../search` | **noindex, follow** | 기본 OG |
| `/admin/*` | (관리자) | — | — | **noindex, nofollow** + robots.txt Disallow | — |

- **robots 강제 규칙**(애플리케이션 레벨): `status=DRAFT`이면 `robots_index` 값과 무관하게 **noindex 강제**(data-model 4.3 발행 무결성). 프리뷰 라우트도 noindex.
- **검색 noindex + follow**: 색인은 막되 링크는 따라가게 해 크롤링 깊이는 유지(thin content 패널티 회피).
- **태그는 선별 색인**(D-4″, 2026-08-15 확정): **카테고리 서브탭(큐레이션 태그, X-23)에 등록된 태그만 `index,follow`**, 나머지는 `noindex,follow`. 운영자가 카테고리 편집 화면에서 고른 태그(예: 지원 → 경기·서울·전국)가 곧 색인 대상이므로, 색인 범위를 코드 배포 없이 **관리자 UI로 조정**할 수 있다. 판정 집합은 `lib/seo/indexable-tags.ts` 단일 소스이며 `tag-sitemap.xml` 수록 기준과 공유한다. 페이지네이션 뷰(`?page=`)는 canonical 을 1페이지 URL 로 고정해 중복 색인을 막는다.
  - 색인하지 않는 태그도 `follow` 는 유지해 글 상세로 크롤링 깊이가 이어지게 한다.
  - ⚠️ 서브탭에 없는 태그는 글이 많아도 색인되지 않는다(예: 운영 중 `#주식` postCount 23). 색인시키려면 해당 카테고리 서브탭에 추가하면 된다.

### 3.2 OG / 트위터 카드 태그 (기사·리뷰 상세)

| 태그 | 값 | 출처(data-model) |
|---|---|---|
| `og:type` | `article` | 고정 |
| `og:title` | `meta_title → title` | `post.meta_title`/`title` |
| `og:description` | `meta_description → dek` | `post.meta_description`/`dek` |
| `og:image` | `og_image → cover_image → 기본 OG` | `post.og_image`/`cover_image` |
| `og:image:width` / `height` | `1200` / `630` | 규격 고정 |
| `og:url` | 자기 정규 URL | `canonical_url → 자기 URL` |
| `og:site_name` | 사이트명 | 설정 |
| `article:published_time` | ISO8601 | `post.published_at` |
| `article:modified_time` | ISO8601 | `post.updated_at` |
| `article:section` | 카테고리명 | `category.name` |
| `article:tag` | 태그명들 | `post_tag → tag.name` |
| `twitter:card` | `summary_large_image` | 고정 |
| `twitter:title` / `description` / `image` | OG와 동일 | — |

> **이미지 alt**: `og:image:alt`는 `cover_image_alt`(`post.cover_image_alt`)를 사용 — 접근성 + 이미지 SEO(5장).

### 3.3 `generateMetadata` 매핑 예시 (기사·리뷰 상세)

```ts
// app/(public)/posts/[slug]/page.tsx
export async function generateMetadata(
  { params }: { params: { slug: string } }
): Promise<Metadata> {
  const post = await getPost(params.slug); // fetch + next: { tags: [`post:${params.slug}`] }
  if (!post) return {};

  const title = post.metaTitle ?? post.title;
  const description = post.metaDescription ?? post.dek ?? undefined;
  const ogImage = post.ogImage ?? post.coverImage ?? "/og-default.png"; // 1200×630
  const canonical = post.canonicalUrl ?? `${SITE_URL}/posts/${post.slug}`;
  const index = post.status === "PUBLISHED" && post.robotsIndex;

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index, follow: true },
    openGraph: {
      type: "article",
      title, description, url: canonical, siteName: SITE_NAME,
      images: [{ url: ogImage, width: 1200, height: 630, alt: post.coverImageAlt ?? title }],
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      section: post.category?.name,
      tags: post.tags?.map((t) => t.name),
    },
    twitter: { card: "summary_large_image", title, description, images: [ogImage] },
  };
}
```

> 메타데이터 `fetch`는 본문 fetch와 **같은 캐시 태그**(`post:{slug}`, `posts`)를 공유해 on-demand revalidate(9.2)로 함께 갱신된다.

---

## 4. JSON-LD 구조화 데이터 (schema.org)

base_concept 8.2를 **실제 출력 코드**로 확정. 포스트 타입에 따라 `<script type="application/ld+json">`을 서버 렌더로 삽입(클라이언트 주입 금지 — 크롤러 가시성). 모든 상세에 `BreadcrumbList` 공통, 루트에 `WebSite`+`Organization` 공통.

### 4.1 ARTICLE → `Article` / `NewsArticle`

```json
{
  "@context": "https://schema.org",
  "@type": "NewsArticle",
  "mainEntityOfPage": { "@type": "WebPage", "@id": "https://wowinfo.example/posts/현대차-아이오닉-9-공개" },
  "headline": "현대차, 대형 전기 SUV '아이오닉 9' 공개",
  "image": ["https://wowinfo.example/uploads/ioniq9-cover.webp"],
  "datePublished": "2026-06-10T10:00:00+09:00",
  "dateModified": "2026-06-10T10:00:00+09:00",
  "author": { "@type": "Person", "name": "홍길동" },
  "publisher": {
    "@type": "Organization",
    "name": "와우인포",
    "logo": { "@type": "ImageObject", "url": "https://wowinfo.example/icon.png" }
  },
  "articleSection": "자동차"
}
```

| JSON-LD 필드 | 출처(data-model) |
|---|---|
| `headline` | `post.meta_title → title`(권장 ≤110자) |
| `mainEntityOfPage.@id` | 정규 URL(`canonical_url → 자기 URL`) |
| `image` | `og_image → cover_image`(절대 URL) |
| `datePublished` | `post.published_at`(KST 오프셋) |
| `dateModified` | `post.updated_at` |
| `author.name` | `admin_user.display_name`(작성자=로그인 계정, 12.3) |
| `publisher.logo` | `app/icon.png`(512×512, 11장 정적 파일) |
| `articleSection` | `category.name` |

> `@type`은 뉴스성 글이면 `NewsArticle`, 일반이면 `Article` — 둘 다 허용. 본 프로젝트는 매거진형이라 `NewsArticle` 기본([D-1](#9-미결-결정-open-questions)).

### 4.2 REVIEW → `Review` + `aggregateRating` (★ 리치 스니펫)

```json
{
  "@context": "https://schema.org",
  "@type": "Review",
  "itemReviewed": { "@type": "Product", "name": "테슬라 모델 Y 주니퍼" },
  "reviewRating": {
    "@type": "Rating",
    "ratingValue": 4.5,
    "bestRating": 5,
    "worstRating": 0
  },
  "name": "완성도를 끌어올린 베스트셀러",
  "reviewBody": "대대적 변화는 아니지만 가장 거슬리던 단점들을 정확히 손봤다.",
  "author": { "@type": "Person", "name": "홍길동" },
  "datePublished": "2026-06-09T09:00:00+09:00",
  "publisher": { "@type": "Organization", "name": "와우인포" }
}
```

| JSON-LD 필드 | 출처(data-model) |
|---|---|
| `itemReviewed.name` | `review_detail.subject_name`([D-2](#9-미결-결정-open-questions)/X-5 확정 — 전용 필드, 미입력 시 `title` 폴백) |
| `reviewRating.ratingValue` | `review_detail.overall_score`(numeric(2,1), 0~5) |
| `reviewRating.bestRating` | `5`(고정), `worstRating`=`0` |
| `name` | `review_detail.verdict_title` |
| `reviewBody` | `review_detail.verdict_summary` |
| `author.name` | `admin_user.display_name` |
| `datePublished` | `post.published_at` |

> `overall_score → ratingValue`, `bestRating=5` 매핑으로 **구글 검색결과에 ★ 별점 리치 스니펫** 노출(8.2). `itemReviewed`는 별점 리치 결과의 필수 요건이므로 리뷰 대상명을 반드시 채울 것. 항목별 `score_bars`는 화면 표시용이며 JSON-LD엔 미반영(단일 `aggregateRating`/`reviewRating`만).

### 4.3 공통(모든 상세) → `BreadcrumbList`

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "홈", "item": "https://wowinfo.example/" },
    { "@type": "ListItem", "position": 2, "name": "자동차", "item": "https://wowinfo.example/category/car" },
    { "@type": "ListItem", "position": 3, "name": "현대차, 아이오닉 9 공개", "item": "https://wowinfo.example/posts/현대차-아이오닉-9-공개" }
  ]
}
```

- 레퍼런스 `.crumb`(홈 › 카테고리 › 글)에 1:1 대응. `name`/`item`은 `category.name`·`category.slug`·`post.title`·`post.slug`에서 조립.

### 4.4 사이트 루트 → `WebSite`(+`SearchAction`) · `Organization`

```json
[
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "와우인포",
    "url": "https://wowinfo.example/",
    "potentialAction": {
      "@type": "SearchAction",
      "target": { "@type": "EntryPoint", "urlTemplate": "https://wowinfo.example/search?q={query}" },
      "query-input": "required name=query"
    }
  },
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "와우인포",
    "url": "https://wowinfo.example/",
    "logo": "https://wowinfo.example/icon.png"
  }
]
```

- `WebSite`+`SearchAction`은 **루트 레이아웃(홈)**에만 출력 → 사이트링크 검색창 후보. `urlTemplate`은 `/search?q=` 라우트와 정합. `Organization`은 발행처(publisher) 정보로 Article/Review의 `publisher`와 일치시킨다.

> **구현 팁**: JSON-LD는 재사용 가능한 빌더(`buildArticleLd`/`buildReviewLd`/`buildBreadcrumbLd`)로 분리하고, 출력 시 XSS 방지를 위해 `<` 등을 이스케이프(`JSON.stringify` 후 `</` → `<\/`). 누락 필드는 키 자체를 생략(빈 값 출력 금지 — 리치 결과 검증 실패 방지).

---

## 5. 사이트맵 / robots / RSS

base_concept 8.3. 산출 방식은 Next.js App Router **파일 규약**(`sitemap.ts`/`robots.ts`) 또는 **route handler**(`app/rss.xml/route.ts`).

### 5.1 `sitemap.xml`

**M29 이후 구조 — 사이트맵 인덱스 + 유형별 분할.** `/sitemap.xml`은 **sitemapindex**이고, 실제 URL은 하위 4종이 나눠 담는다. 유형별로 나누면 Search Console에서 **글·카테고리·태그의 색인률을 분리 관측**할 수 있다(단일 sitemap일 땐 어느 유형이 색인 안 되는지 분간이 안 된다).

| 사이트맵 | 대상 | `lastmod` | `priority` |
| --- | --- | --- | --- |
| `/sitemap.xml` | **인덱스**(하위 4종 참조) | 글 최신 `published_at`(post·category 항목) | — |
| `/page-sitemap.xml` | 홈 `/` + 리뷰 허브 `/reviews`(X-32) | 생성 시각 | 1.0 / 0.8 |
| `/post-sitemap.xml` | 발행글(`status=PUBLISHED`) + 커버 `<image:image>` | `published_at` | 0.8 |
| `/category-sitemap.xml` | 전 카테고리 | 소속 글 최신 `published_at`(없으면 생략) | 0.7 |
| `/tag-sitemap.xml` | **색인 대상 태그만**(D-4″ — 아래) | 생략(태그별 최신 발행일 API 없음) | 0.5 |

- **제외**: DRAFT·`/admin`·`/search`. 법적/소개 페이지와 CMS `/p/{slug}`는 분할 전부터 미수록(확대는 별도 결정).
- **`/news-sitemap.xml`은 인덱스에 넣지 않는다** — Google News 전용 채널(48시간 윈도우)이라 성격이 다르고 `robots.txt`가 별도 `Sitemap:` 라인으로 알린다.
- **태그 수록 기준(D-4″)**: **카테고리 서브탭(큐레이션 태그, X-23)의 합집합**만 싣는다. 운영자가 고른 태그라 글이 충분히 쌓여 있고, `subTags`는 `GET /api/categories` 응답에 이미 실려 오므로 **`GET /api/tags`의 `limit` 상한 50과 무관**하다(백엔드 변경 불필요). 판정은 `lib/seo/indexable-tags.ts` 단일 소스이며 **`tag/[slug]`의 robots와 반드시 공유**한다 — 한쪽만 바꾸면 "sitemap엔 있는데 noindex"라는 색인 혼선이 된다.
- **구현**: Next의 `sitemap.ts` 파일 규약은 단일 `urlset`만 표현할 수 있어(sitemapindex 불가) **전부 route handler**로 쓴다(`news-sitemap.xml`과 같은 패턴). 그래서 `app/sitemap.ts`는 삭제됐다 — 되살리면 `app/sitemap.xml/route.ts`와 충돌한다.
- ⚠️ **`export const revalidate`는 리터럴이어야 한다.** Next 세그먼트 config는 빌드 타임에 정적 파싱되므로 상수를 import해 쓰면 `Invalid segment configuration export`로 빌드가 깨진다(M29에서 실제로 겪음). 각 route가 `3600`을 직접 선언한다.
- **경로 유지**: 분할 후에도 `/sitemap.xml` 경로는 그대로라 `robots.txt` 라인과 **Search Console 제출분이 살아 있다 — 재제출 불필요**.
- **무효화 반영 경로**(운영자가 카테고리 서브탭을 고치면 사이트맵이 자동으로 따라오는 근거):
  `PUT /api/admin/categories/{id}` → `CategoryAdminService.invalidateThen` → `CacheInvalidationService.onListMetaChanged` → webhook `tags:["posts","category:all","tag:all"]` → Next `revalidateTag("category:all","max")`. `tag-sitemap.xml`과 `tag/[slug]`의 robots가 **둘 다 `getCategories()`(태그 `category:all`)** 를 쓰므로 한 번의 무효화로 함께 갱신된다.
  ⚠️ `"max"`는 stale-while-revalidate라 **무효화 직후 첫 요청은 옛 값**을 받고 백그라운드 갱신 → 두 번째 요청부터 새 값이다.
- ⚠️ **사이트맵 응답에 긴 `max-age`를 주지 않는다.** 무효화는 Next의 서버 캐시에만 닿으므로, 브라우저·CDN에 1시간짜리 `max-age`를 주면 **엣지에 남은 옛 sitemap이 그대로 나가 무효화가 무의미해진다**. `public, max-age=0, must-revalidate`로 매 요청을 Next로 돌리고 응답은 ISR 캐시에서 낸다(요청 빈도가 낮아 성능 손해 없음). 운영 실측상 `/sitemap.xml`은 Cloudflare에서 `cf-cache-status: DYNAMIC`(엣지 미캐시)이다.
- **한도**: `urlset` 1개당 URL 5만/50MB, 인덱스 1개당 sitemap 5만. 어느 유형이 5만을 넘기면 그 유형만 페이지 분할(`/post-sitemap-1.xml` …)하고 인덱스에 추가한다.

#### 구현 노트 — 왜 파일 규약이 아니라 route handler인가 (M29)

**사이트맵 XML에는 두 종류가 있다.** 확장자는 똑같이 `.xml`이지만 담는 내용이 다르고, 분할에는 후자가 반드시 필요하다.

```xml
<!-- ① urlset — 페이지 URL 목록 -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://wow-infos.com/posts/some-slug</loc></url>
</urlset>

<!-- ② sitemapindex — 사이트맵 파일 목록(URL이 아니라 다른 사이트맵을 가리킴) -->
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://wow-infos.com/post-sitemap.xml</loc></sitemap>
  <sitemap><loc>https://wow-infos.com/tag-sitemap.xml</loc></sitemap>
</sitemapindex>
```

**Next의 `app/sitemap.ts` 파일 규약은 ①만 만들 수 있다.** 반환 타입 `MetadataRoute.Sitemap`이 곧 *URL 객체의 배열*이라, 배열에 담을 수 있는 것이 URL뿐이다 — `<sitemapindex>`를 낼 방법이 타입 차원에서 없다.

`generateSitemaps()`라는 분할 기능이 따로 있지만 **다른 문제를 푼다.**

| | Next `generateSitemaps()` | M29에서 채택한 방식 |
| --- | --- | --- |
| 나누는 기준 | 개수(URL 5만 한도) | **유형**(글/카테고리/태그) |
| 산출 URL | `/sitemap/0.xml`, `/sitemap/1.xml` | `/post-sitemap.xml`, `/tag-sitemap.xml` |
| GSC에서 보이는 것 | "0번·1번 사이트맵" | "글·태그 사이트맵" |

`/sitemap/0.xml`로는 **어느 유형이 색인 안 되는지 분간할 수 없어** 분할 목적(유형별 색인률 관측)을 이루지 못한다. 그래서 route handler로 XML을 직접 조립한다 — `news-sitemap.xml`이 이미 쓰던 패턴이다.

```ts
// app/sitemap.xml/route.ts — 인덱스(하위 4종 참조)
export const revalidate = 3600;              // ⚠️ 리터럴만 허용(상수 import 시 빌드 실패)

export async function GET(): Promise<Response> {
  const lastmod = await latestPublishedAt(); // 글 최신 1건만 가볍게 조회
  return xmlResponse(renderSitemapIndex([
    { loc: `${SITE_URL}/page-sitemap.xml` },
    { loc: `${SITE_URL}/post-sitemap.xml`, lastmod },
    { loc: `${SITE_URL}/category-sitemap.xml`, lastmod },
    { loc: `${SITE_URL}/tag-sitemap.xml` },
  ]));
}
```

```ts
// app/tag-sitemap.xml/route.ts — 하위 urlset. 색인 대상 판정은 robots와 같은 단일 소스.
export const revalidate = 3600;

export async function GET(): Promise<Response> {
  const slugs = await getIndexableTagSlugs();  // 카테고리 subTags 합집합(D-4″)
  return xmlResponse(renderUrlset([...slugs].map((slug) => ({
    loc: `${SITE_URL}/tag/${encodeURIComponent(slug)}`,  // 한글 slug 퍼센트 인코딩
    changefreq: "weekly", priority: 0.5,
  }))));
}
```

> ⚠️ **`app/sitemap.ts`는 반드시 삭제 상태로 둔다.** 되살리면 파일 규약과 `app/sitemap.xml/route.ts`가 **같은 `/sitemap.xml` 경로를 동시에 주장**한다. 파일 규약이 이기면 인덱스가 아니라 옛 `<urlset>`이 서빙된다.
>
> XML 조립·이스케이프·응답 헤더는 `lib/seo/sitemap-xml.ts`에 모아 5개 route가 공유한다(`escapeXml`·`renderUrlset`·`renderSitemapIndex`·`xmlResponse`).

### 5.2 `robots.txt`

**운영자가 raw 본문을 편집한다.** `site_setting.robots_txt`에 저장한 전문을 `app/robots.txt/route.ts`가 그대로 서빙하므로, 크롤링 정책을 **코드 배포 없이** 바꿀 수 있다.

```ts
// app/robots.txt/route.ts — metadata file(app/robots.ts)이 아니라 route handler
export const revalidate = 300;  // getPublicSettings fetch revalidate·'settings' 태그 무효화와 정합

export async function GET(): Promise<Response> {
  const robotsTxt = await getPublicSettings()
    .then((s) => s.robotsTxt)
    .catch(() => null);          // graceful: 백엔드 down 이어도 기본 규칙으로 응답(NFR-8)

  return new Response(buildRobotsTxt(robotsTxt), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=1800",
    },
  });
}
```

- **왜 파일 규약(`app/robots.ts`)이 아닌가**: `MetadataRoute.Robots`는 `rules`/`sitemap`/`host`로 이뤄진 **객체 모델**이라 임의 지시문·주석·`Crawl-delay` 같은 raw 텍스트를 표현할 수 없다. 실제 운영 본문에 Daum 웹마스터 인증 주석(`#DaumWebMasterTool:…`)이 들어 있는데, 이런 줄이 객체 모델로는 불가능하다.
- **미설정·공백이면 404가 아니라 기본 규칙으로 폴백**한다(`DEFAULT_ROBOTS_TXT`). `ads.txt`와 다른 지점이다 — robots.txt 부재는 크롤러에게 "전체 허용"으로 해석되어 `/admin`·`/api/`·`/search`가 열리기 때문이다.
- **`buildRobotsTxt`가 `Sitemap:`·`Host:` 라인을 보장**한다(`lib/site.ts`). 운영자가 raw 편집하다 sitemap 줄을 빠뜨려 색인이 끊기는 실수를 막는 장치이고, 이미 같은 URL이 명시돼 있으면 중복 추가하지 않는다(대소문자 무시).
- **기본 차단 대상**: `Disallow: /admin`(관리자, 3장·8.3) + `/api/` + `/search`(thin, D-3). `/admin`은 robots + 페이지 `noindex` **이중 차단**이다.
- **보장되는 `Sitemap:` 2줄**: `/sitemap.xml`(M29 이후 **인덱스**)과 `/news-sitemap.xml`. 하위 4종은 인덱스가 참조하므로 robots에 따로 적지 않는다.

운영 실측 산출(2026-08-15):

```
User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /search

#DaumWebMasterTool:2bc53591…          ← raw 편집이라 가능한 줄(객체 모델로는 불가)
Sitemap: https://wow-infos.com/sitemap.xml
Sitemap: https://wow-infos.com/news-sitemap.xml
Host: https://wow-infos.com
```

### 5.3 RSS 피드

- **대상**: 최신 발행글 20건. `app/rss.xml/route.ts`가 RSS 2.0 XML을 `Content-Type: application/rss+xml`로 응답한다.
- **캐시**: `revalidate=1800`(30분) + 발행 webhook 시 Cloudflare purge(§6.2).
- **확장 네임스페이스 5종**(피드 리더 정합): `content`·`dc`·`atom`·`media`·`sy`.

| 요소 | 값 | 비고 |
| --- | --- | --- |
| `atom:link rel="self"` | 피드 자기 URL | 리더의 피드 정규화 |
| `generator`·`image`·`sy:*` | 생성기·채널 로고·갱신 주기 힌트 | 채널 메타 |
| `dc:creator` | 글별 `authorName` → 없으면 `author.displayName` | 목록 DTO에 저자가 없어 **상세를 병렬 조회**해 조달. 실패 시 해당 item의 `dc:creator`만 생략 |
| `media:content` | 커버 이미지 절대 URL | `medium="image"`, 커버 없으면 생략 |

- **브랜드는 동적**이다 — 채널 `title`/`description`은 `getSiteName()`/`getSiteDescription()`과 **같은 규약을 브랜딩 1회 조회에서 파생**한다(M9·M16). 사이트명·설명을 하드코딩하지 않는다.
- **본문 전문(`content:encoded`)은 스크래핑 방지를 위해 의도적으로 넣지 않고** 요약(`dek`)만 서빙한다.
- **저자 상세 조회 비용**: 상세 `GET`은 조회수 증가 부작용이 없는 순수 조회이고(증가는 별도 `POST /{slug}/view`), 상세는 이미 캐시되며 피드는 30분당 1회만 재생성되므로 무시할 수준이다.
- **형식 규약**: `title`/`description`/`creator`는 CDATA, `link`·`guid`는 절대 URL(한글 slug `encodeURIComponent`), `pubDate`는 RFC-822(`toUTCString`), `category`는 XML 이스케이프.
- **graceful**: 백엔드 down 시 `getPosts` 실패해도 **빈 channel의 valid XML**을 반환한다(NFR-8).

> **한글 slug 주의**: RSS/sitemap의 `<link>`/`<loc>`는 **퍼센트 인코딩**(`encodeURIComponent`) 필요(10.5). 화면 표시는 디코딩 상태지만 XML 출력은 인코딩.

---

## 6. 캐시 계층 & 무효화

base_concept 9장. **3계층(Cloudflare 엣지 / Next.js ISR / 데이터 패칭)**, Redis 미사용.

### 6.1 계층별 정책

| 계층 | 캐시 대상 | 캐시 제외 | 갱신 방식 |
|---|---|---|---|
| **① Cloudflare(엣지)** | 정적 자산, 공개 페이지 HTML | `/api/*`, `/admin/*`, `/search`, 조회수 | TTL + 발행 시 **purge API**(글단위 우선) |
| **② Next.js ISR** | 기사·카테고리·태그·목록·홈 HTML | `/admin/*`, 검색, 조회수 위젯 | **on-demand revalidation**(`revalidateTag`/`revalidatePath`) + 시간기반 fallback |
| **③ 데이터 패칭(fetch)** | 서버 컴포넌트 `fetch` 결과(태그 부여) | 조회수 등 동적(`no-store`) | `revalidateTag('posts')`, `post:{slug}` 등 |
| **백엔드 API** | (자체 캐시 없음) | — | 공개 GET에 `Cache-Control` 부여해 상위 캐시 활용 |
| **이미지** | nginx 정적 서빙 | — | 파일명 해시 캐시버스팅(10.2) |

**fetch 태그 규약(권장)**: 목록계 `posts`, 글 단위 `post:{slug}`, 카테고리 `category:{slug}`, 태그 `tag:{slug}`, 홈 `home-layout`, 테마 `theme`. → 무효화 시 정밀 타깃팅.

### 6.2 발행 시 무효화 순서 (9.2) — 시퀀스

⚠️ **Cloudflare가 맨 앞이라 Next.js만 revalidate하면 엣지가 옛 HTML을 계속 서빙** → 발행/수정/삭제·홈/테마 저장 시 **두 단계 모두** 수행.

```mermaid
sequenceDiagram
    autonumber
    participant A as 관리자(/admin)
    participant BE as WebFlux 백엔드
    participant N as Next.js revalidate webhook
    participant CF as Cloudflare API
    participant SM as sitemap/rss

    A->>BE: 발행/수정/삭제 (PUT/POST/DELETE /api/admin/posts)
    BE->>BE: DB 저장 (status=PUBLISHED, updated_at 갱신)
    BE->>N: ① POST /api/revalidate (시크릿 토큰 헤더)
    N->>N: revalidateTag('posts'), revalidateTag('post:{slug}')
    N->>N: revalidatePath('/'), '/category/{slug}', '/posts/{slug}'
    N-->>BE: 200 OK (revalidated)
    BE->>CF: ② POST purge_cache (files: 해당 글 URL — 글단위 우선)
    CF-->>BE: 200 OK
    BE->>SM: ③ sitemap/rss 갱신 대상(신규 URL + lastmod) — 다음 재생성/purge
    Note over BE,CF: 전체 purge 지양 · 글단위 URL 퍼지 우선(과도한 purge 방지)
```

- **① Next.js webhook**: `/api/revalidate`는 **시크릿 토큰**(헤더/쿼리)으로 보호 — 토큰 불일치 시 401. 본문에 `slug`/`categorySlug`/타입을 받아 정밀 태그 무효화. **외부 비노출(I-9)**: nginx가 외부 `/api/*`를 전부 WebFlux로 라우팅하므로(infra §3) 본 웹훅은 내부망(backend→frontend:3000) 전용 — 시크릿 토큰과 이중 방어.
- **② Cloudflare purge**: 해당 글 URL(또는 캐시태그) **글단위 퍼지 우선**. 전체 purge는 테마 변경 등 사이트 전역 영향 시에만.
- **③ sitemap/rss**: 신규 URL + lastmod 반영(시간기반 재생성 또는 purge).

### 6.3 동적으로 남기는 것 / 캐시에 포함하는 것

| 항목 | 정책 | 근거 |
|---|---|---|
| 조회수·랭킹 위젯(상세) | **캐시 금지** — 클라이언트 매 방문 `POST /api/posts/{slug}/view` | 7.5·9.3 |
| `/admin/*` | Cloudflare·ISR 모두 제외 + noindex | 9.3 |
| 검색 결과 | 동적 렌더(`no-store`) | 9.3 |
| **관련 기사 섹션** | **ISR 캐시 포함(서버 렌더)** — 태그 겹침 계산, 발행/수정 때만 변함 → on-demand revalidate | 9.3, SEO 내부링크 유리 |
| 홈 "많이 본" 랭킹 | **시간기반 revalidate 5~10분**(완전 실시간 원하면 위젯만 클라이언트 fetch) | 9.4 |

> **안티패턴(금지)**: "조회수 바뀔 때마다 페이지 revalidate" → 매 방문 캐시 무효화로 ISR 의미 상실(7.5·9.3). 조회수는 **캐시 대상에서 빼서** 항상 최신을 보장한다.

---

## 7. 동적 섬 (조회수 · 랭킹)

base_concept 7.5: **정적 페이지 + 동적 섬** 구조. ISR로 박힌 HTML 안에서 조회수만 클라이언트가 직접 fetch.

```
[글 페이지 /posts/[slug]]
 ├─ 제목·본문·메타·관련기사  → ISR 캐시 (길게 OK) ✅ SEO·속도·서버렌더
 └─ <ViewCount> (클라이언트)  → 캐시 안 함, 로드 시 POST /api/posts/{slug}/view 🔄
```

- **조회수 위젯**: 조회수 숫자만 **클라이언트 컴포넌트**(`<ViewCount slug>`)로 분리. 마운트 시 `POST /api/posts/{slug}/view`(증가 + 최신값 응답, 7.4 메모리 버퍼) 호출해 표시. ISR 캐시 시간과 **무관하게 항상 최신**.
- **중복 디바운스**: 같은 방문자 단시간 재호출은 쿠키/세션으로 무시(7.5).
- **레이아웃 안정성**: 위젯 자리에 **placeholder(고정 높이/스켈레톤)** 예약 → CLS 방지(10.7·8장).
- **홈 랭킹**: `ranking` 블록은 조회수 기반이라 발행과 무관하게 변함 → 홈 ISR에 **시간기반 revalidate(5~10분)**로 주기 갱신(9.4). 완전 실시간이 필요하면 랭킹만 클라이언트 fetch로 전환.
- **관련 기사(대비)**: 조회수와 반대로 **ISR 포함·서버 렌더** — 크롤링·내부링크 효과가 커서 클라이언트 fetch보다 유리(9.3).

```tsx
// app/(public)/posts/[slug]/_components/view-count.tsx
"use client";
export function ViewCount({ slug }: { slug: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    fetch(`/api/posts/${encodeURIComponent(slug)}/view`, { method: "POST" })
      .then((r) => r.json()).then((d) => setN(d.viewCount)).catch(() => {});
  }, [slug]);
  // 로드 전엔 고정폭 placeholder로 CLS 방지
  return <span className="views" style={{ minWidth: "4ch", display: "inline-block" }}>
    {n === null ? "—" : n.toLocaleString()}
  </span>;
}
```

---

## 8. 홈 / 광고 배너 캐시 경계

base_concept 9.4·12.7·12.8. 홈은 `home_layout`(블록 배열)대로 ISR 렌더 + 테마는 `theme_config` 파생 토큰.

### 8.1 무효화 트리거

| 변경 | 무효화 범위 | 방식 |
|---|---|---|
| 글 발행/수정/삭제 | 홈 + 해당 카테고리/태그/글 | on-demand(9.2) |
| `home_layout` 저장(홈 빌더, `PUT /api/admin/home-layout`) | **홈만** | on-demand `revalidatePath('/')` + Cloudflare purge `/` |
| `theme_config` 저장(테마 스튜디오, `PUT /api/admin/theme`) | **전 페이지**(토큰 전역 영향) | on-demand 사이트 전체 revalidate + Cloudflare **전체 purge** |
| 랭킹(조회수 기반) | 홈 | 시간기반 revalidate 5~10분 |

> 홈/테마 저장은 **발행과 동일하게 6.2 시퀀스**를 탄다(webhook → purge). 테마는 전 페이지 토큰에 영향이 가므로 변경 시 **사이트 전체** revalidate(예외적 전체 purge 허용).

### 8.2 `ad` 블록 게재기간 ↔ ISR 시간경계 충돌 (12.7 주석)

`ad` 블록 `opts.start`/`end`(YYYY-MM-DD, KST 경계, data-model 6.6)는 **발행 이벤트 없이 시각이 흐르며** 노출/미노출이 바뀜. 그러나 홈은 ISR 캐시라 경계 시각에 자동 반영되지 않는 **시간 경계 충돌**이 발생.

**처리 옵션(택1 또는 조합)**:
1. **홈 시간기반 revalidate(5~10분)에 기대기** — 분 단위 지연 허용 시 가장 단순(권장 기본).
2. **예약 발행 스케줄러(12.5)가 경계 시각에 캐시 무효화** — 정확한 분 단위 시작/종료가 필요할 때.
3. **배너 노출 판정만 요청 시점(서버) 또는 클라이언트에서 처리** — 블록 자리는 ISR로 두고 노출 여부만 동적 판정.

> 대부분 **분 단위 지연 허용** → 옵션 1로 충분. 정확성이 중요한 캠페인만 옵션 2/3.

### 8.3 광고·서드파티 스크립트 캐시 경계

| 요소 | 캐시 | 비고 |
|---|---|---|
| 직접 판매 `ad` 배너 | ✅ ISR(서버 렌더) | 이미지·링크는 정적, 기간 판정만 8.2. `rel="sponsored nofollow"` 기본(12.7) |
| AdSense 자동광고 | ❌ 클라이언트 JS | `<Script afterInteractive>`, 매 방문 로드(11장·14장) |
| Taboola 추천 | ❌ 서드파티 위젯 | `lazyOnload`, 매 방문 로드 |
| 애널리틱스(GA4/Clarity) | ❌ 클라이언트 JS | `site_setting` 동적 주입(11장) |

---

## 9 → 10. Core Web Vitals (10.7)

매거진 + 광고는 **CLS·LCP** 위험이 큼 → SEO·UX 직결. 체크리스트로 관리하고 광고 도입 후 재측정 필수.

### 10.1 CLS(레이아웃 이동) 방지

| 항목 | 조치 |
|---|---|
| 광고 슬롯 | `.ad-*` 컨테이너에 `min-height`/`aspect-ratio`로 **공간 미리 예약**(leaderboard/inarticle/infeed/box/skyscraper 각 규격) |
| 이미지 | `width`/`height` 또는 `aspect-ratio` 명시(`next/image` 자동). `cover_image` **폴백 자리표시자(.ph)**도 동일 비율 유지(정책 A) |
| 동적 삽입 | 조회수·랭킹 위젯, Taboola에 **placeholder 높이 예약**(7장 위젯 minWidth/skeleton) |
| 폰트 | `font-display: swap`로 텍스트 밀림 최소화(아래) |

### 10.2 LCP(최대 콘텐츠 표시) 최적화

| 항목 | 조치 |
|---|---|
| 히어로/커버 | `next/image priority`로 **우선 로딩**, 본문 하단 이미지는 lazy load |
| 스크립트 | 광고·Taboola·애널리틱스는 **지연 로드**(`next/script` `afterInteractive`/`lazyOnload`)로 초기 렌더 방해 최소화 |
| 이미지 포맷 | AVIF→WebP→원본 폴백(`next/image`/`<picture>`, 10.2) — 용량↓ → LCP↓ |
| HTML | 상세는 ISR 정적 HTML이라 TTFB 유리(엣지 캐시) |

### 10.3 폰트(Pretendard)

- `font-display: swap` + **preload**로 FOUT·텍스트 밀림 최소화.
- 레퍼런스의 Pretendard CDN → **셀프호스팅 / `next/font`** 검토(서브셋 + preload로 LCP·CLS 개선).

### 10.4 측정

- **Lighthouse / PageSpeed Insights(PSI)**로 CLS·LCP·INP 주기 점검.
- **광고 도입 후 재측정 필수**(광고가 최대 변수). + **Search Console Core Web Vitals 리포트**(필드 데이터, GA4·Search Console 연동은 11장).

---

## 11. 미결 결정 (Open Questions)

| ID | 항목 | 선택지 | 권장 |
|---|---|---|---|
| D-1 | 기사 JSON-LD 타입 | (a) `Article` / (b) `NewsArticle` | **(b)** 매거진·뉴스성 — 단, 평가성 글은 (a) 허용 |
| D-2 | 리뷰 `itemReviewed.name` 출처 | (a) `post.title` 파싱 / (b) 전용 필드 추가 / (c) `quick_specs`에서 추출 | ✅ **확정 (b)** — `review_detail.subject_name` 추가 완료(data-model v0.3, X-5). 미입력 시 `title` 폴백 |
| D-3 | `/search` robots | (a) noindex,follow / (b) 완전 차단(robots.txt Disallow) | **(b)** Disallow + noindex 이중(thin·무한 쿼리 조합 색인 방지) |
| D-4 | 태그 페이지 sitemap 포함 | (a) 제외(noindex라) / (b) 포함하되 noindex | ~~**(a)**~~ → **D-4′ 로 대체**(아래) |
| D-4′ | 태그 페이지 색인 정책 (2026-08-15 재정의) | (a) noindex + sitemap 제외(기존 D-4) / (b) index + sitemap 포함(전량) | ~~(b)~~ → **D-4″ 로 대체**(전량 색인은 postCount=1 태그의 thin content 위험 + `GET /api/tags` limit 50 상한으로 전량 수록 자체가 불가) |
| D-4″ | 태그 색인 범위 (2026-08-15 확정) | (a) 전량 index / (b) postCount 임계값 필터 / (c) **카테고리 서브탭 큐레이션 태그만** | **(c)** 운영자가 고른 태그만 색인 — 사람이 큐레이션해 글이 충분하고, 색인 범위를 관리자 UI 로 조정 가능. `subTags` 가 `GET /api/categories` 에 실려 와 **태그 API 의 limit 50 상한과 무관**(백엔드 변경 불필요). (b)는 임계값 경계에서 색인 상태가 흔들리고 운영자 의도를 반영 못 함 |
| D-5 | Cloudflare purge 단위 | (a) URL 단위 / (b) Cache-Tag(Enterprise) | ✅ **확정 (a)** — Cloudflare **Free**, URL 단위 글 퍼지(X-12) |
| D-6 | revalidate webhook 위치 | (a) Next.js route handler `/api/revalidate` / (b) 백엔드가 Next 내부 함수 직접 호출 | **(a)** 토큰 보호 route handler(프론트·백엔드 분리 토폴로지에 정합) |
| D-7 | 예약 발행 경계 캐시 | (a) 시간기반 5~10분 / (b) 스케줄러가 정시 무효화 | **(b)** 예약 발행은 스케줄러(12.5)가 도래 시각에 9.2 무효화 — 분 단위 정확 |

> ✅ **2026-06-12 일괄 확정**: D-1·D-3·D-4·D-6·D-7 권장안 확정(D-2=X-5, D-5=X-12). 변경 시 [README 결정 로그](./README.md#결정-로그-decision-log) 동기화.
>
> 🔄 **2026-08-15 D-4 번복 → D-4″ 확정**: Search Console 의 "'NOINDEX' 태그에 의해 제외됨" 리포트에 `/tag/*` 가 계속 잡히던 건(정상 동작이나 유효성 검사는 구조상 항상 실패) 확인 후 태그 색인을 허용하되(D-4′), 운영 데이터상 태그 대다수가 `postCount=1` 이라 **전량이 아니라 카테고리 서브탭 큐레이션 태그만** 색인하는 D-4″ 로 확정. 같은 작업에서 사이트맵을 **인덱스 + 유형별 4종**으로 분할(§5.1) — `app/sitemap.ts` 는 삭제되고 `app/sitemap.xml/route.ts` 가 인덱스를 낸다.

> 결정되면 본 문서 + base_concept(7·8·9장) + data-model.md 동기화.

---

## 부록 A. 라우트별 Next.js 구현 매핑 (요약)

| 라우트/산출물 | 구현 위치 | 핵심 옵션 |
|---|---|---|
| 홈 | `app/(public)/page.tsx` | ISR, `revalidate=300~600`(랭킹), fetch 태그 `home-layout`/`posts`/`theme` |
| 카테고리 | `app/(public)/category/[slug]/page.tsx` | ISR, `generateStaticParams`(카테고리), fetch 태그 `category:{slug}` |
| 리뷰 허브 | `app/(public)/reviews/page.tsx` | ISR, fetch 태그 `posts`(type=REVIEW), X-32 |
| 상세 | `app/(public)/posts/[slug]/page.tsx` | ISR, `generateMetadata` + JSON-LD, `<ViewCount>` 클라이언트 섬 |
| 태그 | `app/(public)/tag/[slug]/page.tsx` | ISR, robots 는 큐레이션 태그만 index(D-4″) — `lib/seo/indexable-tags.ts` |
| 사이트맵 | `app/sitemap.xml/route.ts`(인덱스) + `page`/`post`/`category`/`tag`-sitemap route | 전부 route handler, `revalidate=3600` 리터럴. `app/sitemap.ts` 는 삭제(충돌) |
| 검색 | `app/(public)/search/page.tsx` | 동적(`dynamic = "force-dynamic"` 또는 `no-store`), noindex |
| 관리자 | `app/(admin)/admin/**` | 동적, middleware 인증 가드, noindex |
| robots | `app/robots.txt/route.ts` | **route handler**(운영자 raw 편집 — `site_setting.robots_txt`). `buildRobotsTxt`가 Sitemap·Host 보장, 미설정 시 기본 규칙 폴백 |
| rss | `app/rss.xml/route.ts` | `revalidate=1800`, RSS 2.0 + content/dc/atom/media/sy 네임스페이스 |
| news sitemap | `app/news-sitemap.xml/route.ts` | `revalidate=600`, 최근 48h·URL 1,000 상한. 사이트맵 인덱스 **밖** |
| revalidate webhook | `app/api/revalidate/route.ts` | 시크릿 토큰, `revalidateTag`/`revalidatePath` |
| 기본 OG 이미지 | `app/og-default.png`(또는 `opengraph-image`) | 1200×630 |
| favicon 세트 | `app/favicon.ico`/`icon.png`/`apple-icon.png` | App Router 자동 link |

> **추가 제안**: ① 상세에 `app/(public)/posts/[slug]/opengraph-image.tsx`로 **동적 OG 이미지 생성**(`og_image` 미지정 글의 폴백 자동화) 검토. ② `/preview/[token]` 프리뷰 라우트는 `no-store`+noindex로 명시(7.1.6) — 토큰 발급=`POST /api/admin/posts/{id}/preview-token`, DRAFT 조회=`GET /api/posts/preview/{token}`(X-16, api-spec v0.2). ③ JSON-LD는 **리치 결과 테스트(search.google.com/test/rich-results)**로 발행 시 검증 권장.
