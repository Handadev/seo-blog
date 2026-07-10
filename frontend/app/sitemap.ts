/*
 * sitemap.xml — Next App Router 파일 규약(MetadataRoute.Sitemap). seo-rendering §5.1·T4.3.
 *
 * 대상: 홈 / + 리뷰 허브 /reviews + 전 카테고리 + 발행글(PUBLISHED) 전체.
 * 제외: 태그(D-4: 태그는 noindex라 sitemap 미포함), DRAFT·/admin·/search.
 * lastmod: 글=updatedAt, 카테고리=소속 글 최신 updatedAt(없으면 생략), 홈/reviews=now.
 * 한글 slug 는 encodeURIComponent(§10.5 — XML <loc> 는 퍼센트 인코딩).
 *
 * graceful: 백엔드 down 시 getPosts/getCategories 실패해도 최소 정적 항목
 * (홈·/reviews)은 항상 반환해 200 빈 sitemap 을 서빙한다(NFR-8).
 *
 * 산출은 단일 sitemap(URL 5만/50MB 한도 내). 콘텐츠 증가 시 generateSitemaps()
 * 로 /sitemap/[id].xml 분할 — 그때 totalPages 기반 id 슬라이스를 추가한다.
 */

import type { MetadataRoute } from "next";

import { getCategories, getPosts } from "@/lib/api";
import { SITE_URL, absoluteImageUrl } from "@/lib/site";
import type { PostSummary } from "@/lib/types";

/** 시간기반 재생성(초) — 발행 webhook purge(§6.2) 사이의 fallback. */
export const revalidate = 3600; // 1시간

/** 발행글 전량을 getPosts 페이지네이션으로 순회 수집. 최신순. */
async function getAllPublishedPosts(): Promise<PostSummary[]> {
  const size = 50; // 서버 size 상한
  const first = await getPosts({ sort: "latest", page: 0, size });
  const all = [...first.content];
  for (let page = 1; page < first.totalPages; page++) {
    const next = await getPosts({ sort: "latest", page, size });
    all.push(...next.content);
  }
  return all;
}

/** 절대 URL 생성 — 경로의 한글 slug 는 호출측에서 이미 encodeURIComponent 된 상태. */
function url(path: string): string {
  return `${SITE_URL}${path}`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  // 백엔드 down 에도 항상 서빙하는 최소 정적 항목.
  const staticEntries: MetadataRoute.Sitemap = [
    { url: url("/"), lastModified: now, changeFrequency: "hourly", priority: 1 },
    {
      url: url("/reviews"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  // 데이터는 독립 fetch — 한쪽이 죽어도 다른 쪽은 살린다.
  const [posts, categoriesRes] = await Promise.all([
    getAllPublishedPosts().catch(() => [] as PostSummary[]),
    getCategories()
      .then((r) => r.content)
      .catch(() => []),
  ]);

  // 카테고리 lastmod = 소속 글 최신 updatedAt(목록은 updatedAt 미포함 → publishedAt 사용).
  // 소속 글이 없으면 lastModified 생략.
  const latestByCategory = new Map<string, string>();
  for (const p of posts) {
    const slug = p.category.slug;
    const prev = latestByCategory.get(slug);
    if (!prev || p.publishedAt > prev) latestByCategory.set(slug, p.publishedAt);
  }

  const categoryEntries: MetadataRoute.Sitemap = categoriesRes.map((c) => {
    const lastmod = latestByCategory.get(c.slug);
    return {
      url: url(`/category/${encodeURIComponent(c.slug)}`),
      ...(lastmod ? { lastModified: lastmod } : {}),
      changeFrequency: "daily" as const,
      priority: 0.7,
    };
  });

  // 커버 이미지를 <image:image> 로 첨부 — Next 가 xmlns:image 네임스페이스를 자동 부여한다(이미지 검색 유입).
  // coverImage 는 상대(/uploads/...)일 수 있어 절대화. 비어 있으면 images 생략.
  const postEntries: MetadataRoute.Sitemap = posts.map((p) => ({
    url: url(`/posts/${encodeURIComponent(p.slug)}`),
    lastModified: p.publishedAt,
    changeFrequency: "weekly" as const,
    priority: 0.8,
    ...(p.coverImage ? { images: [absoluteImageUrl(p.coverImage)] } : {}),
  }));

  return [...staticEntries, ...categoryEntries, ...postEntries];
}
