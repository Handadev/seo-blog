/*
 * 태그 색인 정책 단일 소스 (M29 — 결정 D-4″).
 *
 * 색인 대상 = **카테고리 서브탭(큐레이션 태그, X-23)에 등록된 태그의 합집합**.
 * 운영자가 카테고리 편집에서 고른 태그(예: 지원 → 경기·서울·전국)만 검색 색인 대상이며,
 * 글 작성 중 즉석 생성된 나머지 태그는 noindex,follow 로 남는다.
 *
 * 이 정책을 택한 이유(D-4″ 경위):
 *  - D-4: 태그 전면 noindex → GSC "'NOINDEX' 태그에 의해 제외됨" 에 상시 노출되고
 *    유효성 검사가 구조적으로 항상 실패.
 *  - D-4′: 태그 전면 index → 운영 태그 대다수가 postCount=1 이라 thin content ·
 *    글 상세와의 카니발라이제이션 위험. 게다가 GET /api/tags 는 limit 상한 50 이라
 *    전량 수록도 불가능했다.
 *  - D-4″(현행): 운영자 큐레이션 태그만 색인. 사람이 고른 태그라 글이 충분히 쌓여 있고,
 *    subTags 는 GET /api/categories 응답에 이미 실려 오므로 **태그 API 의 limit 50
 *    상한과 무관**하다(백엔드 변경 불필요).
 *
 * 소비처는 두 곳이며 반드시 같은 집합을 봐야 한다(robots 와 sitemap 의 불일치 = 색인 혼선):
 *  - app/(public)/tag/[slug]/page.tsx  — robots index 여부
 *  - app/tag-sitemap.xml/route.ts      — sitemap 수록 여부
 */

import { getCategories } from "@/lib/api";

/**
 * 색인 대상 태그 slug 집합(전 카테고리 subTags 합집합).
 *
 * graceful: 카테고리 fetch 실패 시 **빈 집합** = 전 태그 noindex.
 * 카테고리 조회는 헤더 내비게이션도 함께 쓰는 호출이라, 실패한 시점은 사이트 전면 장애이고
 * 그때 태그 robots 값은 부차적이다(NFR-8 의 "200 은 서빙" 원칙만 지킨다).
 */
export async function getIndexableTagSlugs(): Promise<Set<string>> {
  const categories = await getCategories()
    .then((r) => r.content)
    .catch(() => []);

  const slugs = new Set<string>();
  for (const c of categories) {
    for (const t of c.subTags ?? []) {
      const trimmed = t.trim();
      if (trimmed) slugs.add(trimmed);
    }
  }
  return slugs;
}
