/*
 * DRAFT 프리뷰 라우트 — /preview/[token] (M6 — T6.21, api-spec §4.11·seo-rendering 부록 A).
 *
 * 에디터 "미리보기"가 발급한 단기 HMAC 토큰으로 미발행 글(DRAFT 포함)을 공개 상세와 동일
 * 레이아웃으로 렌더한다. 토큰 자체가 자격(무인증) — 서버 컴포넌트에서 getPreview(token) 호출.
 *
 *  - **no-store**: 캐시 금지(토큰 단기 수명·미발행 내용). force-dynamic + getPreview 가 no-store.
 *  - **noindex**: robots(index:false, follow:false) — 검색 색인 차단(백엔드 robotsIndex=false 와 이중).
 *  - 레이아웃: 공개 상세(T3.8·3.9)와 동일 — REVIEW 면 ReviewBlock·SpecTable, 본문은 ProseBody.
 *    SINGLE/STANDARD layout 분기도 동일하게 따른다(사이드바·관련기사는 미리보기에서 생략).
 *
 * 이 라우트는 공개 그룹(globals.css 적용) — admin 스타일과 무관하게 공개 prose 그대로 보인다.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPreview } from "@/lib/api";
import type { PostDetail } from "@/lib/types";
import { PostChips, CoverFallback } from "@/components/public";
import { formatDate, readingTime } from "@/components/public/cards/format";
import { ReviewBlock, SpecTable } from "@/components/public/review";
import { ProseBody } from "@/app/(public)/posts/[slug]/ProseBody";

/** 동적 렌더 강제 — 토큰별 1회성, 정적 프리렌더·캐시 금지. */
export const dynamic = "force-dynamic";

/** 프리뷰는 항상 noindex(미발행·단기 토큰). 메타 제목만 가볍게. */
export const metadata: Metadata = {
  title: "미리보기",
  robots: { index: false, follow: false },
};

interface PageParams {
  params: Promise<{ token: string }>;
}

/** 미리보기 안내 배너 — 공개 상세와 구분되는 상단 고지. */
function PreviewBanner({ post }: { post: PostDetail }) {
  return (
    <div
      role="status"
      style={{
        background: "oklch(0.96 0.05 95)",
        color: "oklch(0.45 0.1 80)",
        border: "1px solid oklch(0.85 0.08 95)",
        borderRadius: 10,
        padding: "10px 16px",
        margin: "0 0 22px",
        fontSize: 13.5,
        fontWeight: 600,
        textAlign: "center",
      }}
    >
      미리보기 — 이 페이지는 발행되지 않은 상태({post.status})이며 검색에 노출되지 않습니다.
    </div>
  );
}

/** 본문 칼럼 — 공개 상세 ArticleColumn 과 동일 구조(사이드바·관련기사 제외). */
function ArticleColumn({ post }: { post: PostDetail }) {
  const isReview = post.type === "REVIEW";
  const date = formatDate(post.publishedAt);
  const reading = readingTime(post.readMinutes);
  const meta = [date, reading].filter(Boolean).join(" · ");

  return (
    <article className="article-wrap">
      <header className="article-head">
        <div className="cats">
          <PostChips type={post.type} category={post.category} />
        </div>
        <h1>{post.title}</h1>
        {post.dek && <p className="dek">{post.dek}</p>}
      </header>

      <div className="byline">
        <div className="who">
          <span className="date">{meta}</span>
        </div>
      </div>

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

      {isReview && post.review && <ReviewBlock review={post.review} />}

      <ProseBody html={post.body} />

      {isReview && post.review && <SpecTable groups={post.review.specTable} />}

      {post.tags.length > 0 && (
        <div className="tag-cloud" style={{ margin: "30px 0" }}>
          {post.tags.map((tag) => (
            <span key={tag.id}>#{tag.name}</span>
          ))}
        </div>
      )}
    </article>
  );
}

export default async function PreviewPage({ params }: PageParams) {
  const { token } = await params;
  const post = await getPreview(token);

  // 토큰 만료·위조·대상 없음 → 404(개별 revoke 없음 — 단기 수명으로 갈음).
  if (!post) {
    notFound();
  }

  // 미리보기는 양 레일(광고·사이드바·관련기사)을 생략하고 본문 칼럼만 중앙 배치한다.
  // SINGLE/STANDARD 모두 .wrap 안에서 본문 폭으로 렌더 — 레이아웃 차이는 공개 라우트가 최종 반영.
  return (
    <main className="wrap" style={{ paddingBlock: "36px 60px" }}>
      <PreviewBanner post={post} />
      <ArticleColumn post={post} />
    </main>
  );
}
