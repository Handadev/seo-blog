/*
 * Feed 블록 (screen-spec §4.1 — 썸네일+요약 리스트 + 인피드 광고, 레퍼런스 .feed).
 *
 * getPosts(sort·category·postType) 결과를 PostCard 리스트로 렌더. inAd 면 리스트 중간에
 * AdInline 1개를 삽입(X-32: postType 필터). 섹션 헤더(title) + "전체 보기"(category 지정 시).
 */
import { Fragment } from "react";
import { getPosts } from "@/lib/api";
import { PostCard } from "@/components/public/cards/PostCard";
import { SectionHead } from "@/components/public/cards/SectionHead";
import { AdInline } from "@/components/public/ads/AdSlot";
import { EmptyState } from "./EmptyState";
import { type FeedOpts, toApiSort, toApiType } from "./opts";

export async function FeedBlock({ opts }: { opts: FeedOpts }) {
  const res = await getPosts({
    sort: toApiSort(opts.sort),
    category: opts.category,
    type: toApiType(opts.postType),
    size: opts.count,
  });
  const posts = res.content;
  const moreHref = opts.category ? `/category/${opts.category}` : undefined;
  // 인피드 광고는 리스트 중간(절반 지점)에 1회.
  const adAt = opts.inAd && posts.length >= 2 ? Math.floor(posts.length / 2) : -1;

  return (
    <section>
      {opts.title && <SectionHead title={opts.title} moreHref={moreHref} />}
      {posts.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="feed">
          {posts.map((post, i) => (
            <Fragment key={post.id}>
              <PostCard post={post} />
              {i === adAt && (
                <AdInline
                  label="Sponsored"
                  net="Google AdSense · In-feed"
                  size="피드 인입형 네이티브 광고"
                />
              )}
            </Fragment>
          ))}
        </div>
      )}
    </section>
  );
}
