/*
 * 검색 결과 (T5.4 — screen-spec §4.5, api-spec §4.6 / 레퍼런스 search.html).
 *
 * /search 는 **force-dynamic·no-store·noindex,follow** 다(thin content, seo §5.2·screen §4.5).
 * GET /api/search 는 q·tag 중 최소 하나가 있어야 200 이며, 둘 다 없으면 백엔드가 422 를 던진다.
 * → 빈 쿼리(q·tag 모두 없음)면 fetch 를 생략하고 검색 폼 + 인기 태그만 노출한다.
 * 마크업은 검색 히어로(큰 폼) → 3컬럼(ad-rail + results + sidebar). 결과 제목의 키워드는
 * client <Highlight> 로 <mark> 처리(q escape 정규식). 모든 fetch 는 .catch 폴백(NFR-8).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { getSearch, getTags } from "@/lib/api";
import type { PageResponse, PostSummary, SearchSort } from "@/lib/types";
import { getSiteName } from "@/lib/site";
import {
  CoverFallback,
  PostChips,
  CardMeta,
  Box,
  TagCloud,
  AdSkyscraper,
  AdInline,
  AdBox,
  AdHalfpage,
} from "@/components/public";
import { Highlight } from "./Highlight";
import { SearchSortSelect } from "./SearchSortSelect";

// 검색 결과는 쿼리마다 동적 — 프리렌더/ISR 제외(api-spec §4.6 동적 렌더).
export const dynamic = "force-dynamic";

const emptyPage: PageResponse<PostSummary> = {
  content: [],
  page: 0,
  size: 0,
  totalElements: 0,
  totalPages: 0,
};

const SORTS: SearchSort[] = ["relevance", "latest", "popular"];

interface SearchQuery {
  q?: string;
  tag?: string;
  sort?: string;
  page?: string;
}

/** sort 파라미터 정규화 — 허용 외 값은 relevance. */
function normalizeSort(raw?: string): SearchSort {
  return raw && (SORTS as readonly string[]).includes(raw)
    ? (raw as SearchSort)
    : "relevance";
}

// 검색 결과 메타(§3.1) — robots **noindex,follow**. canonical 은 부여하지 않는다
// (쿼리별 thin URL 을 정규 URL 로 승격하지 않음). title 은 q 반영.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchQuery>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const q = sp.q?.trim();
  const siteName = await getSiteName();
  const title = q ? `‘${q}’ 검색 결과 — ${siteName}` : `검색 — ${siteName}`;
  return {
    // absolute 로 layout 의 title.template(`%s · 와우인포`) 접미사 중복을 막는다.
    title: { absolute: title },
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchQuery>;
}) {
  const sp = await searchParams;
  // 백엔드 최대 길이(100) 미러 — 과도 입력 클램프.
  const q = (sp.q?.trim() ?? "").slice(0, 100);
  const tag = (sp.tag?.trim() ?? "").slice(0, 100);
  const sort = normalizeSort(sp.sort);
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const hasQuery = q.length > 0 || tag.length > 0;

  // q·tag 중 하나라도 있을 때만 검색(둘 다 없으면 백엔드 422 → fetch 생략). 실패 시 에러 플래그.
  let results: PageResponse<PostSummary> = emptyPage;
  let failed = false;
  if (hasQuery) {
    try {
      results = await getSearch({ q: q || undefined, tag: tag || undefined, sort, page });
    } catch {
      failed = true;
    }
  }

  return (
    <>
      <div className="wrap search-hero">
        <span className="eyebrow">검색 결과</span>
        <h1>
          {q ? (
            <>
              ‘<span className="q">{q}</span>’ 검색 결과
            </>
          ) : (
            "검색"
          )}
        </h1>
        {/* 큰 검색 폼 — GET /search 로 제출(서버가 다시 렌더). q 만 폼 입력, tag/sort 는 링크 진입. */}
        <form className="search-form-lg" role="search" action="/search" method="get">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="검색어를 입력하세요"
            aria-label="검색어"
            autoComplete="off"
          />
          <button className="btn" type="submit">
            검색
          </button>
        </form>
      </div>

      <main className="wrap layout">
        <aside className="ad-rail">
          <AdSkyscraper />
        </aside>

        <div>
          {!hasQuery ? (
            // 빈 쿼리: 폼만 + 인기 태그 안내(사이드바에도 노출).
            <div className="no-results">
              <h3>검색어를 입력하세요</h3>
              <p>제목·본문에서 찾거나, 아래 인기 태그로 둘러보세요.</p>
            </div>
          ) : failed ? (
            // 에러 상태(§6 공통).
            <div className="no-results">
              <h3>검색 중 오류가 발생했습니다</h3>
              <p>잠시 후 다시 시도해 주세요.</p>
            </div>
          ) : results.totalElements === 0 ||
            // page 범위초과(totalElements>0 이나 해당 페이지 content 빈): "총 N건"+빈 그리드
            // 혼란 상태 대신 0건 분기로 렌더.
            (results.content.length === 0 && page > 0) ? (
            // 0건.
            <div className="no-results">
              <h3>{q ? `‘${q}’ 검색 결과가 없습니다` : "검색 결과가 없습니다"}</h3>
              <p>다른 검색어를 입력하거나 추천 태그로 둘러보세요.</p>
            </div>
          ) : (
            <>
              <div className="results-bar">
                <span className="count">
                  총 <b>{results.totalElements}</b>건의 결과
                </span>
                <SearchSortSelect sort={sort} q={q || undefined} tag={tag || undefined} />
              </div>

              <div className="results">
                {results.content.map((post, i) => (
                  <ResultCard key={post.id} post={post} q={q} insertAdBefore={i === 3} />
                ))}
              </div>

              <Pagination
                q={q}
                tag={tag}
                sort={sort}
                page={results.page}
                totalPages={results.totalPages}
              />
            </>
          )}
        </div>

        <aside className="sidebar">
          <AdBox />
          <SearchSidebar />
          <AdHalfpage />
        </aside>
      </main>
    </>
  );
}

/** 결과 카드 한 건(.result) — 16:9 썸네일 + 칩 + <mark> 하이라이트 제목 + 발췌 + 메타. */
function ResultCard({
  post,
  q,
  insertAdBefore,
}: {
  post: PostSummary;
  q: string;
  insertAdBefore?: boolean;
}) {
  const href = `/posts/${post.slug}`;
  return (
    <>
      {/* 결과 중간 인라인 광고(레퍼런스 search.html — 4번째 결과 앞 1회). */}
      {insertAdBefore && <AdInline className="result-inline-ad" />}
      <article className="result">
        <Link href={href} aria-hidden tabIndex={-1} style={{ display: "block" }}>
          <CoverFallback
            src={post.coverImage}
            alt={post.coverImageAlt || post.title}
            ratio="16-9"
            type={post.type}
            categoryColor={post.category.color}
          />
        </Link>
        <div className="result-body">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <PostChips type={post.type} category={post.category} />
          </div>
          <h3>
            <Link href={href}>
              <Highlight text={post.title} q={q} />
            </Link>
          </h3>
          {post.dek && <p className="excerpt">{post.dek}</p>}
          <CardMeta post={post} />
        </div>
      </article>
    </>
  );
}

/** 검색 사이드바 — 인기 태그(X-27: 인기 검색어 미도입, 인기 태그로 대체). fetch 실패 시 빈 배열. */
async function SearchSidebar() {
  const tags = await getTags({ sort: "popular", limit: 6 }).catch(() => ({
    content: [],
  }));
  return (
    <Box title="인기 태그">
      <TagCloud tags={tags.content} />
    </Box>
  );
}

/** 페이지네이션 — 이전/다음 + "N / M". q·tag·sort 쿼리 유지. 0-base page. */
function Pagination({
  q,
  tag,
  sort,
  page,
  totalPages,
}: {
  q: string;
  tag: string;
  sort: SearchSort;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (tag) qs.set("tag", tag);
    if (sort !== "relevance") qs.set("sort", sort);
    if (p > 0) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/search?${s}` : "/search";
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

/* 페이지네이션 보조 span(앵커 아님 → .cat-tabs a 스타일 미적용) 인라인 픽스 — reviews 와 동일. */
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
