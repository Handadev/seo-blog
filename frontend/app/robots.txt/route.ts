/*
 * /robots.txt — route handler(GET). seo-rendering §5.2·T4.4·D-3.
 *
 * 관리자가 site_setting(robots_txt)에 저장한 raw 본문을 코드 배포 없이 /robots.txt 로 text/plain 서빙한다.
 * 미설정/공백이면 기본 규칙으로 폴백(ads.txt 와 달리 404 가 아님 — robots.txt 부재는 "전체 허용"으로 해석되어
 * /admin·/api/·/search 크롤링이 열리므로). buildRobotsTxt 가 어느 경우든 Sitemap·Host 라인을 보장한다.
 *
 * metadata file(app/robots.ts) 대신 route handler 를 쓰는 이유: 운영자가 robots.txt 전문을 raw 로 편집하므로
 * MetadataRoute.Robots 객체 모델로는 표현할 수 없다(임의 지시문·주석·Crawl-delay 등).
 *
 * 캐시: 본문 신선도는 getPublicSettings 의 'settings' 태그 무효화(설정 PUT 시 백엔드가 사이트 전체 무효화)에
 * 의존한다. graceful: 백엔드 down 시 getPublicSettings 실패해도 기본 규칙으로 폴백(코어 색인 정책 유지, NFR-8).
 */

import { getPublicSettings } from "@/lib/api";
import { buildRobotsTxt } from "@/lib/site";

/** 시간기반 재생성(초) — getPublicSettings fetch 의 revalidate(300)·'settings' 태그 무효화와 정합. */
export const revalidate = 300;

export async function GET(): Promise<Response> {
  const robotsTxt = await getPublicSettings()
    .then((s) => s.robotsTxt)
    .catch(() => null);

  return new Response(buildRobotsTxt(robotsTxt), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // 짧은 신선 캐시 + SWR — 설정 변경(태그 무효화) 반영 지연 최소화, stale 동안 백그라운드 재검증.
      "Cache-Control": "public, max-age=300, stale-while-revalidate=1800",
    },
  });
}
