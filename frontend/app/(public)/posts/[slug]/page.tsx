/*
 * 글 상세 /posts/[slug] (T3.8 ARTICLE · T3.9 REVIEW · T3.12 옛 slug 301).
 *
 * type 으로 ARTICLE/REVIEW 분기, layout 으로 STANDARD(3컬럼)/SINGLE(풀폭) 분기(§4.3·§4.4).
 * 데이터: getPost(slug). null(404) 이면 getRedirect 폴백 → 있으면 permanentRedirect(301),
 * 없으면 notFound()(X-6 — 404 폴백 시에만 redirect 테이블 조회).
 * ISR: getPost 가 revalidate/캐시태그를 부여하므로 페이지는 정적 셸로 프리렌더된다(seo §6.3).
 * SEO 메타·JSON-LD 는 M4 — 여기선 다루지 않는다.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getPost, getPosts, getRedirect } from "@/lib/api";
import { rankingRefreshSeconds } from "@/lib/cache-config";
import type { PostDetail, PostSummary, PublicBranding } from "@/lib/types";
import { SITE_URL, absoluteUrl, getSiteBranding } from "@/lib/site";
import { buildPostMetadata } from "@/lib/seo/metadata";
import { JsonLd } from "@/lib/seo/LdScript";
import { decodeSlugParam } from "@/lib/seo/slug";
import {
  buildArticleLd,
  buildBreadcrumbLd,
  buildReviewLd,
  type BreadcrumbItem,
} from "@/lib/seo/jsonld";
import {
  PostChips,
  CoverFallback,
  PostCard,
  Box,
  RankList,
  AdBox,
  AdHalfpage,
  ViewCount,
} from "@/components/public";
import { RankingIsland } from "@/components/public/sidebar/RankingIsland";
import { formatDate, readingTime } from "@/components/public/cards/format";
import { ReviewBlock, SpecTable } from "@/components/public/review";
import { ProseBody } from "./ProseBody";
import { PostToc } from "./PostToc";
import { ShareButtons } from "./ShareButtons";
import { buildToc } from "@/lib/toc";

/** ISR — on-demand 무효화(M6) 누락 대비 시간기반 폴백(seo-rendering §6.3). */
export const revalidate = 300;

interface PageParams {
  params: Promise<{ slug: string }>;
}

/**
 * 글 상세 메타(§3.1·3.2·3.3) — getPost 본문과 동일 함수 재사용(캐시 태그 공유).
 * 404 면 빈 메타({}) — 본체에서 301/notFound 처리. robots index 는
 * PUBLISHED && robotsIndex 일 때만 true(DRAFT 면 강제 noindex — 공개 라우트는 PUBLISHED 만).
 */
export async function generateMetadata({
  params,
}: PageParams): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);
  const post = await getPost(slug);
  if (!post) return {};

  const branding = await getSiteBranding();

  return buildPostMetadata({
    slug: post.slug,
    title: post.title,
    dek: post.dek,
    metaTitle: post.metaTitle,
    metaDescription: post.metaDescription,
    ogImage: post.ogImage,
    coverImage: post.coverImage,
    coverImageAlt: post.coverImageAlt,
    canonicalUrl: post.canonicalUrl,
    index: post.status === "PUBLISHED" && post.robotsIndex,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    sectionName: post.category?.name,
    tagNames: post.tags?.map((t) => t.name),
    siteName: branding.nameKo,
  });
}

/**
 * 글 상세 JSON-LD(§4) — ARTICLE→NewsArticle / REVIEW→Review + 공통 BreadcrumbList.
 * 서버 렌더 <script> 1개로 배열 삽입(이미지·점수 절대화·string→Number 변환은 빌더가 처리).
 */
function PostJsonLd({
  post,
  branding,
}: {
  post: PostDetail;
  branding: PublicBranding;
}) {
  const isReview = post.type === "REVIEW";
  const canonical = post.canonicalUrl || `${SITE_URL}/posts/${post.slug}`;
  // 작성자명(M19.8) — 글별 override 우선, 없으면 계정 표시 이름. 바이라인과 동일 effective 값.
  const authorName = post.authorName ?? post.author.displayName;

  const primary =
    isReview && post.review
      ? buildReviewLd({
          title: post.title,
          subjectName: post.review.subjectName ?? "",
          overallScore: post.review.overallScore,
          verdictTitle: post.review.verdictTitle,
          verdictSummary: post.review.verdictSummary,
          authorName,
          publishedAt: post.publishedAt,
          branding,
        })
      : buildArticleLd({
          slug: post.slug,
          title: post.title,
          metaTitle: post.metaTitle,
          ogImage: post.ogImage,
          coverImage: post.coverImage,
          publishedAt: post.publishedAt,
          updatedAt: post.updatedAt,
          authorName,
          categoryName: post.category.name,
          canonicalUrl: canonical,
          branding,
        });

  // breadcrumb: 홈 › (리뷰허브 | 카테고리) › 글제목 (X-32).
  const crumbs: BreadcrumbItem[] = [
    { name: "홈", item: `${SITE_URL}/` },
    isReview
      ? { name: "리뷰", item: `${SITE_URL}/reviews` }
      : {
          name: post.category.name,
          item: absoluteUrl(`/category/${encodeURIComponent(post.category.slug)}`),
        },
    { name: post.title, item: canonical },
  ];

  return <JsonLd data={[primary, buildBreadcrumbLd(crumbs)]} />;
}

/** breadcrumb: 홈 › 카테고리(REVIEW면 리뷰허브) › 글제목 (X-32). */
function Breadcrumb({ post }: { post: PostDetail }) {
  const isReview = post.type === "REVIEW";
  const midHref = isReview ? "/reviews" : `/category/${post.category.slug}`;
  const midLabel = isReview ? "리뷰" : post.category.name;
  return (
    <div className="crumb">
      <Link href="/">홈</Link>
      <span className="sep">›</span>
      <Link href={midHref}>{midLabel}</Link>
      <span className="sep">›</span>
      <span>{post.title}</span>
    </div>
  );
}

/** 바이라인 — 작성자명 · 작성일 · (수정일) · 읽는시간 · 조회수(동적 섬) · 공유 버튼. */
function Byline({ post }: { post: PostDetail }) {
  const date = formatDate(post.publishedAt);
  const reading = readingTime(post.readMinutes);
  // 수정일(M27) — 지원금·요금처럼 수치가 바뀌는 주제에서 최신성은 신뢰도 요소라 화면에도 표기한다.
  // 발행일과 '날짜'가 다르고 실제로 발행 이후일 때만(예약 발행은 updatedAt < publishedAt 이라 미노출).
  // 파싱 실패 시 Date.parse 가 NaN → 비교가 false 이므로 자동 미노출.
  const updated = formatDate(post.updatedAt);
  const showUpdated =
    updated !== "" &&
    updated !== date &&
    Date.parse(post.updatedAt) > Date.parse(post.publishedAt);
  const meta = [date, showUpdated ? `수정 ${updated}` : "", reading]
    .filter(Boolean)
    .join(" · ");
  // 작성자명(M19.8) — 글별 override 우선, 없으면 계정 표시 이름.
  const author = post.authorName ?? post.author?.displayName;
  return (
    <div className="byline">
      <div className="who">
        {author && <span className="byline-author">{author}</span>}
        <span className="date">{meta}</span>
      </div>
      {/* 조회수(동적 섬) — ISR 캐시와 무관하게 마운트 시 클라이언트가 fetch(seo §7). */}
      <ViewCount slug={post.slug} />
      <ShareButtons title={post.title} />
    </div>
  );
}

/** 글 본문 칼럼(article-wrap) — STANDARD/SINGLE 공통. relatedSlot 은 STANDARD 만 전달. */
function ArticleColumn({
  post,
  related,
}: {
  post: PostDetail;
  related: PostSummary[];
}) {
  const isReview = post.type === "REVIEW";
  // 본문 H2/H3 → 목차 항목 + 헤딩 id 주입(M26). 헤딩 2개 미만이면 PostToc 가 null 렌더.
  const { html: bodyHtml, items: tocItems } = buildToc(post.body);
  return (
    <article className="article-wrap">
      <Breadcrumb post={post} />

      <header className="article-head">
        <div className="cats">
          <PostChips type={post.type} category={post.category} />
        </div>
        <h1>{post.title}</h1>
        {post.dek && <p className="dek">{post.dek}</p>}
      </header>

      <Byline post={post} />

      <figure>
        <CoverFallback
          src={post.coverImage}
          alt={post.coverImageAlt || post.title}
          ratio="16-9"
          type={post.type}
          categoryColor={post.category.color}
          focusX={post.coverFocusX}
          focusY={post.coverFocusY}
          // 상세 커버는 above-the-fold LCP 요소 — 즉시 로드(lazy 해제·fetchPriority=high).
          priority
          // .article-wrap 760px(모바일 100vw) — 과대 large 전송 방지.
          sizes="(max-width: 808px) 100vw, 760px"
        />
      </figure>

      {/* REVIEW: 커버 직후 평가 블록(verdict·quick-specs·score-bars·pros-cons). */}
      {isReview && post.review && <ReviewBlock review={post.review} />}

      {/* 본문 자동 목차(M26) — 헤딩 2개+ 일 때 본문 최상단에 접이식 카드. 헤딩 id 는 bodyHtml 에 주입됨. */}
      <PostToc items={tocItems} />

      {/* 본문 HTML — 살균 후 단일 컴포넌트로 격리 주입(security §6.2). 인아티클 광고 포함. */}
      <ProseBody html={bodyHtml} />

      {/* REVIEW 상세 스펙표 — 본문 뒤 배치(§4.4). */}
      {isReview && post.review && <SpecTable groups={post.review.specTable} />}

      {/* 태그 클라우드 — PostDetail.tags 는 count 없는 TagDto[] 라 직접 마크업(.tag-cloud). */}
      {post.tags.length > 0 && (
        <div className="tag-cloud" style={{ margin: "30px 0" }}>
          {post.tags.map((tag) => (
            <Link key={tag.id} href={`/tag/${tag.slug}`}>
              #{tag.name}
            </Link>
          ))}
        </div>
      )}

      {/* 관련 기사 — STANDARD 만(SINGLE 미노출, §4.3). */}
      {related.length > 0 && (
        <>
          <hr className="hr" />
          <div className="section-head" style={{ marginTop: 34 }}>
            <h2>{isReview ? "다른 리뷰도 보기" : "관련 기사"}</h2>
          </div>
          <div className="feed">
            {related.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        </>
      )}
    </article>
  );
}

/**
 * 우측 사이드바 — 광고 박스 + (리뷰=평점높은리뷰[쓰기구동, 서버렌더] / 기사=인기랭킹[조회수, 클라 섬]) + 하프페이지.
 * 인기랭킹은 트래픽으로 변하므로 RankingIsland 로 분리(라우트 캐시와 무관하게 주기 갱신).
 */
function Sidebar({
  post,
  ratingPosts,
  rankingRefresh,
}: {
  post: PostDetail;
  ratingPosts: PostSummary[];
  rankingRefresh: number;
}) {
  const isReview = post.type === "REVIEW";
  return (
    <aside className="sidebar">
      <AdBox />
      {isReview
        ? ratingPosts.length > 0 && (
            <Box title="평점 높은 리뷰">
              <RankList posts={ratingPosts} />
            </Box>
          )
        : (
            <Box title="지금 가장 많이 본">
              <RankingIsland limit={4} refreshSeconds={rankingRefresh} />
            </Box>
          )}
      <AdHalfpage />
    </aside>
  );
}

export default async function PostDetailPage({ params }: PageParams) {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);

  const post = await getPost(slug);

  // 404 → 옛 slug 폴백(T3.12). 매핑 있으면 301, 없으면 404(X-6 — 폴백 시에만 조회).
  if (!post) {
    const redirect = await getRedirect(slug);
    if (redirect) {
      permanentRedirect(`/posts/${redirect.slug}`);
    }
    notFound();
  }

  const isSingle = post.layout === "SINGLE";
  const isReview = post.type === "REVIEW";

  // JSON-LD publisher 브랜드(M9) — settings 태그 캐시 공유. fetch 실패 시 기본 브랜드 폴백.
  const branding = await getSiteBranding();

  // STANDARD 만 관련 기사·사이드바를 서버 렌더(ISR). SINGLE 은 양 레일 제거(§4.3).
  // 사이드바: 리뷰면 평점 높은 리뷰(X-18, 쓰기구동 → 서버), 기사면 인기 랭킹(조회수 → 클라 섬).
  const relatedQuery = {
    category: post.category.slug,
    ...(isReview ? { type: "REVIEW" as const } : {}),
    sort: "latest" as const,
    size: 5,
  };
  let related: PostSummary[] = [];
  let ratingPosts: PostSummary[] = [];
  let rankingRefresh = 300;
  if (!isSingle) {
    const relatedP = getPosts(relatedQuery).catch(() => ({ content: [] as PostSummary[] }));
    if (isReview) {
      const [relatedRes, ratingRes] = await Promise.all([
        relatedP,
        getPosts({ type: "REVIEW", sort: "rating", size: 4 }).catch(() => ({
          content: [] as PostSummary[],
        })),
      ]);
      related = relatedRes.content.filter((p) => p.slug !== post.slug).slice(0, 4);
      ratingPosts = ratingRes.content.filter((p) => p.slug !== post.slug).slice(0, 4);
    } else {
      const [relatedRes, refresh] = await Promise.all([relatedP, rankingRefreshSeconds()]);
      related = relatedRes.content.filter((p) => p.slug !== post.slug).slice(0, 4);
      rankingRefresh = refresh;
    }
  }

  // SINGLE: 풀폭 — layout 그리드 미적용, article-wrap 만(관련기사 미노출).
  if (isSingle) {
    return (
      <main className="wrap" style={{ paddingBlock: "36px 60px" }}>
        <PostJsonLd post={post} branding={branding} />
        <ArticleColumn post={post} related={[]} />
      </main>
    );
  }

  // STANDARD: 2컬럼(article-wrap · sidebar). M20.1: 좌측 광고 레일 제거(no-ad-rail).
  return (
    <main className="wrap layout no-ad-rail">
      <PostJsonLd post={post} branding={branding} />
      <ArticleColumn post={post} related={related} />
      <Sidebar post={post} ratingPosts={ratingPosts} rankingRefresh={rankingRefresh} />
    </main>
  );
}
