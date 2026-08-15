/*
 * 사이트맵 공용 데이터 수집 (M29 — seo-rendering §5.1).
 *
 * post-sitemap 과 category-sitemap 이 같은 "발행글 전량" 을 필요로 한다(카테고리 lastmod =
 * 소속 글 최신 발행일). 두 route 가 각자 호출해도 **Next fetch 캐시가 같은 URL 을 흡수**하므로
 * 백엔드 왕복은 늘지 않는다(lib/api.ts 가 revalidate + 'posts' 태그로 캐싱).
 */

import { getPosts } from "@/lib/api";
import type { PostSummary } from "@/lib/types";

/*
 * ⚠️ 재생성 주기(revalidate)는 여기서 상수로 내보내지 않는다. Next 의 route segment config
 * (`export const revalidate`)는 **빌드 타임에 정적 파싱**되므로 import 한 식별자를 쓰면
 * "Invalid segment configuration export" 로 빌드가 깨진다. 각 sitemap route 가 리터럴 3600 을
 * 직접 선언한다(기존 news-sitemap.xml 이 리터럴 600 을 쓰는 것과 같은 이유).
 */

/** 발행글 전량을 getPosts 페이지네이션으로 순회 수집. 최신순. */
export async function getAllPublishedPosts(): Promise<PostSummary[]> {
  const size = 50; // 서버 size 상한
  const first = await getPosts({ sort: "latest", page: 0, size });
  const all = [...first.content];
  for (let page = 1; page < first.totalPages; page++) {
    const next = await getPosts({ sort: "latest", page, size });
    all.push(...next.content);
  }
  return all;
}

/** 카테고리 slug → 소속 글 최신 publishedAt. 목록 DTO 에 updatedAt 이 없어 publishedAt 을 쓴다. */
export function latestPublishedByCategory(
  posts: PostSummary[],
): Map<string, string> {
  const latest = new Map<string, string>();
  for (const p of posts) {
    const slug = p.category.slug;
    const prev = latest.get(slug);
    if (!prev || p.publishedAt > prev) latest.set(slug, p.publishedAt);
  }
  return latest;
}
