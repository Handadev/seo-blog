/*
 * 카테고리 목록 (T3.7 — screen-spec §4.2 / 레퍼런스 category.html).
 *
 * cat-hero(eyebrow + 카테고리명 h1 + 설명) + 서브탭([전체]+category.subTags, X-23)
 * 까지가 정적 쉘(params + 카테고리 메타). 본문 그리드·페이지네이션은 ?tag=/?page= 쿼리에
 * 의존하므로 <Suspense> 경계 안의 자식(CategoryFeed)에서 searchParams 를 await 해 동적 처리한다.
 * → 기본 "전체" 뷰는 ISR 쉘로 서빙되고, 쿼리 뷰만 동적 렌더(Next16). description 폴백(X-22).
 * 모든 fetch 는 .catch 폴백 — 백엔드 down 에도 throw 금지(NFR-8). 미존재 slug → notFound().
 */
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  getCategories,
  getPosts,
  getRanking,
  getTags,
} from "@/lib/api";
import type { CategoryDto, PageResponse, PostSummary } from "@/lib/types";
import { SITE_URL, getSiteName } from "@/lib/site";
import { buildListMetadata } from "@/lib/seo/metadata";
import { decodeSlugParam } from "@/lib/seo/slug";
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
import { CatTabs } from "./CatTabs";

const emptyPage: PageResponse<PostSummary> = {
  content: [],
  page: 0,
  size: 0,
  totalElements: 0,
  totalPages: 0,
};

/** 카테고리 description 미입력 시 폴백 소개문(X-22). */
function categoryDescription(cat: CategoryDto): string {
  return (
    cat.description ??
    `${cat.name} 카테고리의 최신 소식과 깊이 있는 이야기를 전합니다.`
  );
}

/** 카테고리 slug 사전 생성(ISR). 백엔드 미응답 시 [] 폴백(빌드 실패 방지). */
export async function generateStaticParams() {
  try {
    const { content } = await getCategories();
    return content.map((cat) => ({ slug: cat.slug }));
  } catch {
    return [];
  }
}

/**
 * 카테고리 메타(§3.1) — title="카테고리명 — 와우인포", description=설명||폴백,
 * canonical=기본 카테고리 URL(?tag= 쿼리 뷰도 동일 → 쿼리 조합 색인 방지, §2 노트).
 * getCategories 는 본문과 동일 함수 재사용(캐시 태그 'category:all' 공유).
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);
  const [{ content: categories }, siteName] = await Promise.all([
    getCategories().catch(() => ({ content: [] as CategoryDto[] })),
    getSiteName(),
  ]);
  const category = categories.find((c) => c.slug === slug);
  const name = category?.name ?? slug;

  return buildListMetadata({
    title: `${name} — ${siteName}`,
    description: category
      ? categoryDescription(category)
      : `${slug} 카테고리의 최신 소식과 깊이 있는 이야기를 전합니다.`,
    canonical: `${SITE_URL}/category/${encodeURIComponent(slug)}`,
    siteName,
  });
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tag?: string; page?: string }>;
}) {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);

  // 카테고리 메타(히어로·서브탭) — searchParams 비의존이라 정적 쉘에서 읽는다.
  const { content: categories } = await getCategories().catch(() => ({
    content: [] as CategoryDto[],
  }));
  const category = categories.find((c) => c.slug === slug);
  if (categories.length > 0 && !category) notFound();

  return (
    <>
      <div className="wrap cat-hero">
        <span className="eyebrow">카테고리</span>
        <h1>{category?.name ?? slug}</h1>
        <p>
          {category
            ? categoryDescription(category)
            : `${slug} 카테고리의 최신 소식과 깊이 있는 이야기를 전합니다.`}
        </p>
        <CatTabs slug={slug} subTags={category?.subTags ?? []} />
      </div>

      <main className="wrap layout">
        <aside className="ad-rail">
          <AdSkyscraper />
        </aside>

        <Suspense fallback={<GridSkeleton />}>
          {/* tag/page 쿼리 의존 — searchParams 는 이 경계 안에서만 await(동적). */}
          <CategoryFeed slug={slug} searchParams={searchParams} />
        </Suspense>

        <aside className="sidebar">
          <AdBox />
          <CategorySidebar slug={slug} />
          <AdHalfpage />
        </aside>
      </main>
    </>
  );
}

/** 본문 그리드 + 페이지네이션 — searchParams(tag·page) 의존(동적). */
async function CategoryFeed({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: Promise<{ tag?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const activeTag = sp.tag;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);

  const posts = await getPosts({ category: slug, tag: activeTag, page }).catch(
    () => emptyPage,
  );

  return (
    <div>
      {posts.content.length === 0 ? (
        <div className="no-results">
          <h3>이 카테고리에 글이 없습니다</h3>
          <p>곧 새로운 소식으로 찾아오겠습니다.</p>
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
            basePath={`/category/${slug}`}
            tag={activeTag}
            page={posts.page}
            totalPages={posts.totalPages}
          />
        </>
      )}
    </div>
  );
}

/** 사이드바 위젯(이 카테고리 인기글·인기 태그) — searchParams 비의존. fetch 실패 시 빈 배열. */
async function CategorySidebar({ slug }: { slug: string }) {
  const [ranking, tags] = await Promise.all([
    getRanking({ category: slug, limit: 4 }).catch(() => ({
      content: [] as PostSummary[],
    })),
    getTags({ sort: "popular", limit: 6 }).catch(() => ({ content: [] })),
  ]);

  return (
    <>
      <Box title="이 카테고리 인기글">
        <RankList posts={ranking.content} />
      </Box>
      <Box title="인기 태그">
        <TagCloud tags={tags.content} />
      </Box>
    </>
  );
}

/**
 * 페이지네이션 — 이전/다음 + "N / M" 표기. 0-base page.
 * tag 가 있으면 쿼리에 유지(쿼리 뷰 페이지 이동).
 */
function Pagination({
  basePath,
  tag,
  page,
  totalPages,
}: {
  basePath: string;
  tag?: string;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (tag) qs.set("tag", tag);
    if (p > 0) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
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
