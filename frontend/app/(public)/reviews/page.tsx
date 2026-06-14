/*
 * 리뷰 허브 (T3.10 — screen-spec §4.6, X-32 / 레퍼런스 review.html·category.html 골격).
 *
 * type=REVIEW 글 전용 목록. 히어로(eyebrow "리뷰" + 고정 소개문) + 카테고리 필터 탭까지가
 * 정적 쉘이다. 결과 바(건수·정렬)·그리드·페이지네이션은 ?category=/?sort=/?page= 쿼리에
 * 의존하므로 <Suspense> 경계 안의 자식(ReviewFeed)에서 searchParams 를 await 해 동적 처리한다.
 * → 기본 뷰는 ISR 쉘로 서빙, 쿼리 뷰만 동적 렌더(Next16). canonical 은 /reviews(M4).
 * 모든 fetch 는 .catch 폴백 — 백엔드 down 에도 throw 금지(NFR-8).
 */
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getCategories, getPosts, getTags } from "@/lib/api";
import type { CategoryDto, PageResponse, PostSummary } from "@/lib/types";
import { SITE_URL, getSiteName } from "@/lib/site";
import { buildListMetadata } from "@/lib/seo/metadata";
import {
  GCard,
  Box,
  RankList,
  TagCloud,
  AdSkyscraper,
  AdInline,
  AdBox,
  AdHalfpage,
} from "@/components/public";
import { GridSkeleton } from "@/components/public/GridSkeleton";
import { SortSelect } from "./SortSelect";
import { ReviewTabs, type ReviewTab } from "./ReviewTabs";

const REVIEW_INTRO =
  "자동차와 IT 기기를 직접 써보고 솔직하게 평가합니다. 별점과 함께 좋았던 점·아쉬운 점을 정리했습니다.";

const emptyPage: PageResponse<PostSummary> = {
  content: [],
  page: 0,
  size: 0,
  totalElements: 0,
  totalPages: 0,
};

// 리뷰 허브 메타(§3.1) — title="리뷰 — 사이트명", canonical=/reviews(?category= 필터 뷰도
// 동일), index,follow. M9: 사이트명 동적이라 generateMetadata 로 전환(settings 캐시 공유).
export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return buildListMetadata({
    title: `리뷰 — ${siteName}`,
    description: REVIEW_INTRO,
    canonical: `${SITE_URL}/reviews`,
    siteName,
  });
}

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; sort?: string; page?: string }>;
}) {
  // 카테고리 필터 탭 — searchParams 비의존이라 정적 쉘에서 읽는다.
  const { content: categories } = await getCategories().catch(() => ({
    content: [] as CategoryDto[],
  }));
  const tabs: ReviewTab[] = [{ slug: "", name: "전체" }, ...categories];

  return (
    <>
      <div className="wrap cat-hero">
        <span className="eyebrow">리뷰</span>
        <h1>리뷰</h1>
        <p>{REVIEW_INTRO}</p>
        <ReviewTabs tabs={tabs} />
      </div>

      <main className="wrap layout">
        <aside className="ad-rail">
          <AdSkyscraper />
        </aside>

        <Suspense fallback={<GridSkeleton />}>
          {/* category/sort/page 쿼리 의존 — searchParams 는 이 경계 안에서만 await(동적). */}
          <ReviewFeed searchParams={searchParams} />
        </Suspense>

        <aside className="sidebar">
          <AdBox />
          <ReviewSidebar />
          <AdHalfpage />
        </aside>
      </main>
    </>
  );
}

/** 결과 바 + 본문 그리드 + 페이지네이션 — searchParams(category·sort·page) 의존(동적). */
async function ReviewFeed({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; sort?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const activeCategory = sp.category;
  const sort: "latest" | "rating" = sp.sort === "rating" ? "rating" : "latest";
  const page = Math.max(0, Number(sp.page ?? 0) || 0);

  const posts = await getPosts({
    type: "REVIEW",
    category: activeCategory,
    sort: sort === "rating" ? "rating" : "latest",
    page,
  }).catch(() => emptyPage);

  return (
    <div>
      <div className="results-bar">
        <span className="count">
          총 <b>{posts.totalElements}</b>건의 리뷰
        </span>
        <SortSelect sort={sort} category={activeCategory} />
      </div>

      {posts.content.length === 0 ? (
        <div className="no-results">
          <h3>아직 리뷰가 없습니다</h3>
          <p>곧 솔직한 리뷰로 찾아오겠습니다.</p>
        </div>
      ) : (
        <>
          <div className="grid">
            {posts.content.slice(0, 4).map((post) => (
              <GCard key={post.id} post={post} />
            ))}
          </div>

          {posts.content.length > 4 && (
            <>
              <AdInline />
              <div className="grid">
                {posts.content.slice(4).map((post) => (
                  <GCard key={post.id} post={post} />
                ))}
              </div>
            </>
          )}

          <Pagination
            category={activeCategory}
            sort={sort}
            page={posts.page}
            totalPages={posts.totalPages}
          />
        </>
      )}
    </div>
  );
}

/** 사이드바 위젯(평점 높은 리뷰·인기 태그) — searchParams 비의존. fetch 실패 시 빈 배열. */
async function ReviewSidebar() {
  const [topRated, tags] = await Promise.all([
    // 사이드바 "평점 높은 리뷰"(X-18) — 평점순 상위.
    getPosts({ type: "REVIEW", sort: "rating", size: 4 }).catch(() => ({
      content: [] as PostSummary[],
    })),
    getTags({ sort: "popular", limit: 6 }).catch(() => ({ content: [] })),
  ]);

  return (
    <>
      <Box title="평점 높은 리뷰">
        <RankList posts={topRated.content} />
      </Box>
      <Box title="인기 태그">
        <TagCloud tags={tags.content} />
      </Box>
    </>
  );
}

/** 페이지네이션 — 이전/다음 + "N / M". category·sort 쿼리 유지. 0-base page. */
function Pagination({
  category,
  sort,
  page,
  totalPages,
}: {
  category?: string;
  sort: "latest" | "rating";
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (category) qs.set("category", category);
    if (sort === "rating") qs.set("sort", "rating");
    if (p > 0) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/reviews?${s}` : "/reviews";
  };

  return (
    <nav
      className="cat-tabs"
      style={{ justifyContent: "center", marginTop: 34 }}
      aria-label="페이지 이동"
    >
      {page > 0 ? (
        <Link href={href(page - 1)}>이전</Link>
      ) : (
        <span style={pagenavDisabled} aria-disabled>
          이전
        </span>
      )}
      <span style={pagenavIndicator}>{`${page + 1} / ${totalPages}`}</span>
      {page < totalPages - 1 ? (
        <Link href={href(page + 1)}>다음</Link>
      ) : (
        <span style={pagenavDisabled} aria-disabled>
          다음
        </span>
      )}
    </nav>
  );
}

/* 페이지네이션 보조 span(앵커가 아니라 .cat-tabs a 스타일 미적용) 인라인 픽스. */
const pagenavBase: React.CSSProperties = {
  padding: "8px 16px",
  borderRadius: 100,
  fontSize: 14,
  fontWeight: 600,
  border: "1px solid var(--border)",
};
const pagenavIndicator: React.CSSProperties = {
  ...pagenavBase,
  color: "var(--text)",
  background: "var(--surface)",
};
const pagenavDisabled: React.CSSProperties = {
  ...pagenavBase,
  color: "var(--text-faint)",
  background: "var(--surface)",
  opacity: 0.55,
};
