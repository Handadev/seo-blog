/*
 * 카테고리 목록 (T3.7·M23 — screen-spec §4.2 / 레퍼런스 category.html).
 *
 * cat-hero(eyebrow + 카테고리명 h1 + 설명) + 서브탭([전체]+category.subTags, X-23)까지가
 * 정적 쉘(params + 카테고리 메타)이다. 서브탭은 항상 노출하며(M23 #2) 태그 클릭 → ?tag → 글목록
 * 블록이 필터한다. CatTabs 는 useSearchParams 를 쓰므로 <Suspense> 로 감싼다.
 *
 * 본문은 홈빌더식 "기본 블록 포함" 모델(M23): category.layout 이 비어있으면 암묵적으로
 * [{postList(list)}] 1개로 해석해 렌더한다(빈 화면 아님). 레이아웃 블록을 순서대로 렌더하되,
 * postList 블록만 ?page·?tag 에 의존하므로 <Suspense> 경계 안에서 searchParams 를 await 한다(동적).
 * 나머지 블록(hero/grid/ranking/ad 등)은 기존 정적 블록 렌더(withCategoryContext + BlockRenderer).
 *
 * 모든 fetch 는 .catch 폴백 — 백엔드 down 에도 throw 금지(NFR-8). 미존재 slug → notFound().
 */
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getCategories,
  getTags,
} from "@/lib/api";
import { rankingRefreshSeconds } from "@/lib/cache-config";
import type {
  CategoryDto,
  HomeLayoutBlock,
} from "@/lib/types";
import { SITE_URL, getSiteName } from "@/lib/site";
import { buildListMetadata } from "@/lib/seo/metadata";
import { decodeSlugParam } from "@/lib/seo/slug";
import {
  Box,
  TagCloud,
  AdBox,
  AdHalfpage,
} from "@/components/public";
import { RankingIsland } from "@/components/public/sidebar/RankingIsland";
import {
  BlockRenderer,
  isBlockVisible,
} from "@/components/public/blocks/BlockRenderer";
import { PostListBlock } from "@/components/public/blocks/PostListBlock";
import { parsePostList } from "@/components/public/blocks/opts";
import { EmptyState } from "@/components/public/blocks/EmptyState";
import { GridSkeleton } from "@/components/public/GridSkeleton";
import { CatTabs } from "./CatTabs";

/** layout 이 비어있을 때의 암묵 기본 블록(M23 — 글목록 리스트). */
const DEFAULT_LAYOUT: HomeLayoutBlock[] = [
  { type: "postList", enabled: true, opts: { display: "list" } },
];

/** 카테고리 description 미입력 시 폴백 소개문(X-22). */
function categoryDescription(cat: CategoryDto): string {
  return (
    cat.description ??
    `${cat.name} 카테고리의 최신 소식과 깊이 있는 이야기를 전합니다.`
  );
}

// 주의: generateStaticParams 를 두지 않는다(tag/[slug] 와 동일 모델).
// 본문 글목록 블록이 <Suspense> 경계 안에서 searchParams(?page·?tag)를 await 하는데,
// generateStaticParams 가 있으면 이 라우트가 빌드 정적 프리렌더 대상이 되어 그 컨텍스트에서
// searchParams 접근이 DYNAMIC_SERVER_USAGE 로 터진다(→ 500). 정적 파라미터를 두지 않으면
// 카테고리 페이지는 tag 와 똑같이 on-demand 로 렌더·캐시되어 정상 동작한다.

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

  // M23: layout 이 비어있으면 암묵적으로 기본 글목록 블록 1개로 해석(빈 화면 아님).
  const raw = category?.layout ?? [];
  const layout = raw.length > 0 ? raw : DEFAULT_LAYOUT;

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
        {/* 서브탭 항상 노출(M23 #2) — 태그 클릭 → ?tag → 글목록 블록 필터. */}
        <Suspense fallback={<nav className="cat-tabs" />}>
          <CatTabs slug={slug} subTags={category?.subTags ?? []} />
        </Suspense>
      </div>

      <CategoryLayout slug={slug} layout={layout} searchParams={searchParams} />
    </>
  );
}

/**
 * 카테고리 layout 블록 렌더(M23) — 홈(/)과 동형(본문+사이드바 2컬럼).
 * 노출 판정(isBlockVisible)을 통과한 블록을 순서대로 렌더하되:
 *  - postList 블록은 ?page·?tag 의존이라 <Suspense> 경계 안에서 searchParams 를 await(동적).
 *  - 나머지(hero/feed/grid/ranking/ad 등)는 기존 정적 블록 렌더. feed/grid/category 블록의
 *    opts.category 가 비어있으면 이 카테고리 slug 를 주입한다(블록을 카테고리 스코프로 자동 연결).
 * 운영자가 블록에 다른 카테고리를 명시했으면 그 의도를 존중한다(덮어쓰지 않음).
 */
function CategoryLayout({
  slug,
  layout,
  searchParams,
}: {
  slug: string;
  layout: HomeLayoutBlock[];
  searchParams: Promise<{ tag?: string; page?: string }>;
}) {
  const scoped = layout.map((block) => withCategoryContext(block, slug));
  const visible = scoped.filter(isBlockVisible);

  return (
    <main className="wrap layout no-ad-rail">
      <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
        {visible.length === 0 ? (
          <EmptyState />
        ) : (
          visible.map((block, i) =>
            block.type === "postList" ? (
              <Suspense key={`${block.type}-${i}`} fallback={<GridSkeleton />}>
                <PostListBlock
                  slug={slug}
                  opts={parsePostList(block.opts)}
                  searchParams={searchParams}
                />
              </Suspense>
            ) : (
              <BlockRenderer key={`${block.type}-${i}`} block={block} />
            ),
          )
        )}
      </div>

      <aside className="sidebar">
        <AdBox />
        <CategorySidebar slug={slug} />
        <AdHalfpage />
      </aside>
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

/** 사이드바 위젯(이 카테고리 인기글·인기 태그) — searchParams 비의존. fetch 실패 시 빈 배열. */
async function CategorySidebar({ slug }: { slug: string }) {
  // 카테고리 인기글(조회수)은 클라이언트 섬으로 분리, 인기 태그(글 수)는 서버 렌더 유지.
  const [refresh, tags] = await Promise.all([
    rankingRefreshSeconds(),
    getTags({ sort: "popular", limit: 6 }).catch(() => ({ content: [] })),
  ]);

  return (
    <>
      <Box title="이 카테고리 인기글">
        <RankingIsland limit={4} category={slug} refreshSeconds={refresh} />
      </Box>
      <Box title="인기 태그">
        <TagCloud tags={tags.content} />
      </Box>
    </>
  );
}

