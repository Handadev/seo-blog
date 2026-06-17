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
import type {
  CategoryDto,
  HomeLayoutBlock,
  PageResponse,
  PostSummary,
} from "@/lib/types";
import { SITE_URL, getSiteName } from "@/lib/site";
import { buildListMetadata } from "@/lib/seo/metadata";
import { decodeSlugParam } from "@/lib/seo/slug";
import {
  GCard,
  Box,
  RankList,
  TagCloud,
  AdInline,
  AdBox,
  AdHalfpage,
} from "@/components/public";
import {
  BlockRenderer,
  isBlockVisible,
} from "@/components/public/blocks/BlockRenderer";
import { HomeSidebar } from "@/components/public/blocks/HomeSidebar";
import { EmptyState } from "@/components/public/blocks/EmptyState";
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

  // M20.2: 카테고리에 layout(블록 배열)이 있으면 홈처럼 블록 렌더, 없으면 현행 기본 그리드.
  // 각 블록 opts.category 가 비어있으면 이 카테고리 slug 를 주입해 블록을 카테고리 스코프로 동작시킨다.
  const layout = category?.layout ?? [];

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
        {/* 큐레이션 서브탭은 기본 그리드 뷰에서만 의미 — layout 모드에선 블록이 자체 필터를 가짐. */}
        {layout.length === 0 && (
          <CatTabs slug={slug} subTags={category?.subTags ?? []} />
        )}
      </div>

      {layout.length > 0 ? (
        <CategoryLayout slug={slug} layout={layout} />
      ) : (
        <main className="wrap layout no-ad-rail">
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
      )}
    </>
  );
}

/**
 * 카테고리 layout 블록 렌더(M20.2) — 홈(/)과 동형(M20.1 광고 레일 제거 후 본문+사이드바 2컬럼).
 * 노출 판정(isBlockVisible)을 통과한 블록을 순서대로 렌더하되, feed/grid/category 블록의
 * opts.category 가 비어있으면 이 카테고리 slug 를 주입한다(블록을 카테고리 스코프로 자동 연결).
 * 운영자가 블록에 다른 카테고리를 명시했으면 그 의도를 존중한다(덮어쓰지 않음).
 */
function CategoryLayout({
  slug,
  layout,
}: {
  slug: string;
  layout: HomeLayoutBlock[];
}) {
  const scoped = layout.map((block) => withCategoryContext(block, slug));
  const visible = scoped.filter(isBlockVisible);

  return (
    <main className="wrap layout no-ad-rail">
      <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
        {visible.length === 0 ? (
          <EmptyState />
        ) : (
          visible.map((block, i) => (
            <BlockRenderer key={`${block.type}-${i}`} block={block} />
          ))
        )}
      </div>

      <HomeSidebar />
    </main>
  );
}

/** category 컨텍스트 적용 블록 type(opts.category 를 가지는 블록). */
const CATEGORY_SCOPED_TYPES = new Set(["feed", "grid", "category"]);

/**
 * 블록 opts.category 가 비어있으면 현재 카테고리 slug 를 주입한다(불변 — 새 객체 반환).
 * 비대상 type(hero/ranking/ad/newsletter)·이미 category 가 지정된 블록은 그대로 둔다.
 */
function withCategoryContext(
  block: HomeLayoutBlock,
  slug: string,
): HomeLayoutBlock {
  if (!CATEGORY_SCOPED_TYPES.has(block.type)) return block;
  const cur = block.opts?.category;
  if (typeof cur === "string" && cur.trim() !== "") return block;
  return { ...block, opts: { ...block.opts, category: slug } };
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
