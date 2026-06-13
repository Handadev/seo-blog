/*
 * 글 상세 /posts/[slug] (T3.8 ARTICLE · T3.9 REVIEW · T3.12 옛 slug 301).
 *
 * type 으로 ARTICLE/REVIEW 분기, layout 으로 STANDARD(3컬럼)/SINGLE(풀폭) 분기(§4.3·§4.4).
 * 데이터: getPost(slug). null(404) 이면 getRedirect 폴백 → 있으면 permanentRedirect(301),
 * 없으면 notFound()(X-6 — 404 폴백 시에만 redirect 테이블 조회).
 * ISR: getPost 가 revalidate/캐시태그를 부여하므로 페이지는 정적 셸로 프리렌더된다(seo §6.3).
 * SEO 메타·JSON-LD 는 M4 — 여기선 다루지 않는다.
 */
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getPost, getPosts, getRedirect, getRanking } from "@/lib/api";
import type { PostDetail, PostSummary } from "@/lib/types";
import {
  PostChips,
  CoverFallback,
  PostCard,
  Box,
  RankList,
  AdSkyscraper,
  AdBox,
  AdHalfpage,
} from "@/components/public";
import { formatDate, readingTime } from "@/components/public/cards/format";
import { ReviewBlock, SpecTable } from "@/components/public/review";
import { ProseBody } from "./ProseBody";
import { ShareButtons } from "./ShareButtons";

/** ISR — on-demand 무효화(M6) 누락 대비 시간기반 폴백(seo-rendering §6.3). */
export const revalidate = 300;

interface PageParams {
  params: Promise<{ slug: string }>;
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

/** 바이라인 — 작성일 · 읽는시간 · (조회수 placeholder M5) · 공유 버튼. */
function Byline({ post }: { post: PostDetail }) {
  const date = formatDate(post.publishedAt);
  const reading = readingTime(post.readMinutes);
  const meta = [date, reading].filter(Boolean).join(" · ");
  return (
    <div className="byline">
      <div className="who">
        <span className="date">{meta}</span>
      </div>
      {/* 조회수(동적 섬)는 M5 연결 — 자리만 예약(높이 영향 없음). */}
      <span data-viewcount-placeholder hidden />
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
        />
        {post.coverImageAlt && <figcaption>{post.coverImageAlt}</figcaption>}
      </figure>

      {/* REVIEW: 커버 직후 평가 블록(verdict·quick-specs·score-bars·pros-cons). */}
      {isReview && post.review && <ReviewBlock review={post.review} />}

      {/* 본문 HTML — 살균 후 단일 컴포넌트로 격리 주입(security §6.2). 인아티클 광고 포함. */}
      <ProseBody html={post.body} />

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

/** 우측 사이드바 — 광고 박스 + 랭킹(리뷰면 평점높은리뷰) + 하프페이지. */
function Sidebar({
  post,
  ranking,
}: {
  post: PostDetail;
  ranking: PostSummary[];
}) {
  const isReview = post.type === "REVIEW";
  return (
    <aside className="sidebar">
      <AdBox />
      {ranking.length > 0 && (
        <Box title={isReview ? "평점 높은 리뷰" : "지금 가장 많이 본"}>
          <RankList posts={ranking} />
        </Box>
      )}
      <AdHalfpage />
    </aside>
  );
}

export default async function PostDetailPage({ params }: PageParams) {
  const { slug } = await params;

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

  // STANDARD 만 관련 기사·사이드바 랭킹을 서버 렌더(ISR). SINGLE 은 양 레일 제거(§4.3).
  let related: PostSummary[] = [];
  let ranking: PostSummary[] = [];
  if (!isSingle) {
    const [relatedRes, rankingRes] = await Promise.all([
      // 관련 기사: 같은 카테고리 최신글(리뷰면 같은 타입). 본인 제외 후 4건.
      getPosts({
        category: post.category.slug,
        ...(isReview ? { type: "REVIEW" as const } : {}),
        sort: "latest",
        size: 5,
      }).catch(() => ({ content: [] as PostSummary[] })),
      // 사이드바: 리뷰면 평점 높은 리뷰(X-18), 그 외 인기 랭킹.
      isReview
        ? getPosts({ type: "REVIEW", sort: "rating", size: 4 })
            .then((r) => ({ content: r.content }))
            .catch(() => ({ content: [] as PostSummary[] }))
        : getRanking({ limit: 4 }).catch(() => ({
            content: [] as PostSummary[],
          })),
    ]);
    related = relatedRes.content.filter((p) => p.slug !== post.slug).slice(0, 4);
    ranking = rankingRes.content.filter((p) => p.slug !== post.slug).slice(0, 4);
  }

  // SINGLE: 풀폭 — layout 그리드 미적용, article-wrap 만(관련기사 미노출).
  if (isSingle) {
    return (
      <main className="wrap" style={{ paddingBlock: "36px 60px" }}>
        <ArticleColumn post={post} related={[]} />
      </main>
    );
  }

  // STANDARD: 3컬럼(ad-rail · article-wrap · sidebar).
  return (
    <main className="wrap layout">
      <aside className="ad-rail">
        <AdSkyscraper />
      </aside>
      <ArticleColumn post={post} related={related} />
      <Sidebar post={post} ranking={ranking} />
    </main>
  );
}
