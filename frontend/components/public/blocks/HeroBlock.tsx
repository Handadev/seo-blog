/*
 * Hero 블록 (screen-spec §4.1 — 대표 기사 1건, 레퍼런스 index.html .hero).
 *
 * source=auto: 최신 글 1건(getPosts latest). source=manual+postId: 해당 글을 목록에서 매칭.
 * (공개 단건 API 는 slug 기반이라 id 매칭은 최신 목록 안에서 찾고, 없으면 최신으로 폴백.)
 * 좌측 커버(4-3) + 우측 본문(eyebrow·제목·dek·메타). 표시할 글이 없으면 렌더 생략(null).
 */
import Link from "next/link";
import { getPosts } from "@/lib/api";
import type { PostSummary } from "@/lib/types";
import { CoverFallback } from "@/components/public/cards/CoverFallback";
import { PostChips } from "@/components/public/cards/Chip";
import { CardMeta } from "@/components/public/cards/CardMeta";
import type { HeroOpts } from "./opts";

async function resolveHeroPost(opts: HeroOpts): Promise<PostSummary | null> {
  // manual 이면 후보를 넉넉히 받아 id 매칭, auto 이거나 매칭 실패면 최신 1건.
  const wantManual = opts.source === "manual" && opts.postId !== undefined;
  const res = await getPosts({
    sort: "latest",
    size: wantManual ? 50 : 1,
  });
  if (wantManual) {
    const hit = res.content.find((p) => p.id === opts.postId);
    if (hit) return hit;
  }
  return res.content[0] ?? null;
}

export async function HeroBlock({ opts }: { opts: HeroOpts }) {
  const post = await resolveHeroPost(opts);
  if (!post) return null;

  const href = `/posts/${post.slug}`;
  return (
    <article className="hero">
      <Link href={href} aria-hidden tabIndex={-1} style={{ display: "block" }}>
        <CoverFallback
          src={post.coverImage}
          alt={post.coverImageAlt || post.title}
          ratio="4-3"
          type={post.type}
          categoryColor={post.category.color}
          // .hero 1.35fr 컬럼(~780px)→720px 이하 1컬럼(100vw).
          sizes="(max-width: 720px) 100vw, 780px"
        />
      </Link>
      <div className="hero-body">
        {opts.title && <span className="eyebrow">{opts.title}</span>}
        <h2>
          <Link href={href}>{post.title}</Link>
        </h2>
        {post.dek && (
          <Link href={href} aria-hidden tabIndex={-1} className="excerpt-link">
            <p>{post.dek}</p>
          </Link>
        )}
        <div style={{ marginTop: "auto", paddingTop: 22 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            <PostChips type={post.type} category={post.category} />
          </div>
          <CardMeta post={post} />
        </div>
      </div>
    </article>
  );
}
