/*
 * 태그 목록 (T3.11 — screen-spec 2.2 / 레퍼런스 category.html 골격 재사용).
 *
 * 한 태그의 발행글을 그리드로 나열한다. 쉘(히어로·레일·사이드바틀)은 params 만 읽어
 * 정적 프리렌더되고, page 쿼리에 의존하는 그리드/페이지네이션만 <Suspense> 경계 안의
 * 자식(TagFeed)에서 searchParams 를 await 해 동적 처리한다(Next16: 기본 뷰 ISR 쉘 유지).
 * 모든 fetch 는 .catch 폴백 — 백엔드 down 에도 throw 금지(NFR-8).
 * noindex 메타는 M4 에서 처리(여기선 손대지 않음).
 */
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getPosts, getRanking, getTags } from "@/lib/api";
import type { PageResponse, PostSummary } from "@/lib/types";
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

const emptyPage: PageResponse<PostSummary> = {
  content: [],
  page: 0,
  size: 0,
  totalElements: 0,
  totalPages: 0,
};

/**
 * 태그 메타(§3.1) — title="#태그명 — 사이트명", **noindex,follow**(thin content,
 * 색인은 막되 링크는 따라가 크롤링 깊이 유지). canonical=/tag/[slug].
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);
  const siteName = await getSiteName();
  return buildListMetadata({
    title: `#${slug} — ${siteName}`,
    description: `'${slug}' 태그가 달린 글 모음입니다.`,
    canonical: `${SITE_URL}/tag/${encodeURIComponent(slug)}`,
    index: false,
    follow: true,
    siteName,
  });
}

export default async function TagPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);

  return (
    <>
      <div className="wrap cat-hero">
        <span className="eyebrow">태그</span>
        <h1>#{slug}</h1>
        <p>{`'${slug}' 태그가 달린 글 모음입니다.`}</p>
      </div>

      <main className="wrap layout">
        <aside className="ad-rail">
          <AdSkyscraper />
        </aside>

        <Suspense fallback={<GridSkeleton />}>
          {/* page 쿼리 의존 — searchParams 는 이 경계 안에서만 await(동적). */}
          <TagFeed slug={slug} searchParams={searchParams} />
        </Suspense>

        <aside className="sidebar">
          <AdBox />
          <TagSidebar />
          <AdHalfpage />
        </aside>
      </main>
    </>
  );
}

/** 본문 그리드 + 페이지네이션 — searchParams.page 의존(동적). */
async function TagFeed({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);

  const posts = await getPosts({ tag: slug, page }).catch(() => emptyPage);

  return (
    <div>
      {posts.content.length === 0 ? (
        <div className="no-results">
          <h3>이 태그의 글이 없습니다</h3>
          <p>다른 태그를 둘러보세요.</p>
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
            basePath={`/tag/${slug}`}
            page={posts.page}
            totalPages={posts.totalPages}
          />
        </>
      )}
    </div>
  );
}

/** 사이드바 위젯(인기글·인기 태그) — searchParams 비의존. fetch 실패 시 빈 배열. */
async function TagSidebar() {
  const [ranking, tags] = await Promise.all([
    getRanking({ limit: 4 }).catch(() => ({ content: [] as PostSummary[] })),
    getTags({ sort: "popular", limit: 6 }).catch(() => ({ content: [] })),
  ]);

  return (
    <>
      <Box title="지금 인기글">
        <RankList posts={ranking.content} />
      </Box>
      <Box title="인기 태그">
        <TagCloud tags={tags.content} />
      </Box>
    </>
  );
}

/** 페이지네이션 — 이전/다음 + "N / M". 0-base page. */
function Pagination({
  basePath,
  page,
  totalPages,
}: {
  basePath: string;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  const href = (p: number) => (p > 0 ? `${basePath}?page=${p}` : basePath);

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
