/*
 * 글목록 블록 (M23 — 카테고리 기본 피드를 블록화).
 *
 * 카테고리 slug 의 발행글을 페이징·태그필터해 렌더한다. searchParams(?page·?tag)에 의존하므로
 * 카테고리 page 의 <Suspense> 경계 안에서 await 된다(동적). display 로 리스트(가로행)/그리드를
 * 고른다 — 둘 다 광고 split 없는 연속 레이아웃(M23 #1: AdInline null 잔재 제거).
 *
 * fetch 실패는 .catch 로 빈 페이지 폴백(NFR-8 — 백엔드 down 에도 throw 금지).
 */
import Link from "next/link";
import { getPosts } from "@/lib/api";
import type { PageResponse, PostSummary } from "@/lib/types";
import { GCard } from "@/components/public/cards/GCard";
import { PostCard } from "@/components/public/cards/PostCard";
import { SectionHead } from "@/components/public/cards/SectionHead";
import type { PostListOpts } from "./opts";

const emptyPage: PageResponse<PostSummary> = {
  content: [],
  page: 0,
  size: 0,
  totalElements: 0,
  totalPages: 0,
};

interface Props {
  /** 카테고리 slug(이 블록의 스코프). */
  slug: string;
  opts: PostListOpts;
  searchParams: Promise<{ tag?: string; page?: string }>;
}

/** 글목록 블록 — 페이지네이션·태그필터 동적(searchParams 의존). */
export async function PostListBlock({ slug, opts, searchParams }: Props) {
  const sp = await searchParams;
  const activeTag = sp.tag;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);

  const posts = await getPosts({ category: slug, tag: activeTag, page }).catch(
    () => emptyPage,
  );

  return (
    <section>
      {opts.title && <SectionHead title={opts.title} />}
      {posts.content.length === 0 ? (
        <div className="no-results">
          {activeTag ? (
            <>
              <h3>‘{activeTag}’ 태그에 해당하는 글이 없습니다</h3>
              <p>
                <Link href={`/category/${slug}`}>전체 글 보기</Link>
              </p>
            </>
          ) : (
            <>
              <h3>이 카테고리에 글이 없습니다</h3>
              <p>곧 새로운 소식으로 찾아오겠습니다.</p>
            </>
          )}
        </div>
      ) : (
        <>
          {opts.display === "grid" ? (
            <div className="grid">
              {posts.content.map((post) => (
                <GCard key={post.id} post={post} />
              ))}
            </div>
          ) : (
            <div className="feed">
              {posts.content.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          )}

          <Pagination
            basePath={`/category/${slug}`}
            tag={activeTag}
            page={posts.page}
            totalPages={posts.totalPages}
          />
        </>
      )}
    </section>
  );
}

/**
 * 페이지네이션 — 이전/다음 + "N / M" 표기. 0-base page.
 * tag 가 있으면 쿼리에 유지(태그 필터 뷰 페이지 이동).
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
