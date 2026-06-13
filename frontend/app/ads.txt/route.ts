/*
 * /ads.txt — AdSense 퍼블리셔 인증 파일 route handler(GET). base_concept 11장·825 · T7.12.
 *
 * 관리자가 site_setting(ads_txt)에 저장한 본문을 코드 배포 없이 사이트 루트(/ads.txt)로 text/plain 서빙한다
 * (수익 정상화에 중요). 미설정/공백이면 404 — 빈 ads.txt 를 권위 있는 파일로 오인하지 않게 한다.
 *
 * 캐시: 본문 신선도는 getPublicSettings 의 'settings' 태그 무효화(설정 PUT 시 백엔드가 사이트 전체 무효화)에
 * 의존한다. 브라우저/엣지 캐시는 짧게(max-age=300) 두고 stale-while-revalidate 로 백그라운드 재검증해, 광고
 * 코드 변경이 최대 30분 stale 로 남아 수익에 영향 주는 일을 막는다. 라우트 revalidate 도 fetch 태그/300s 와 정합.
 * graceful: 백엔드 down 시 getPublicSettings 실패해도 404 로 폴백(코어 페이지 무영향, NFR-8).
 */

import { getPublicSettings } from "@/lib/api";

/** 시간기반 재생성(초) — getPublicSettings fetch 의 revalidate(300)·'settings' 태그 무효화와 정합. */
export const revalidate = 300;

export async function GET(): Promise<Response> {
  const adsTxt = await getPublicSettings()
    .then((s) => s.adsTxt)
    .catch(() => null);

  if (!adsTxt || !adsTxt.trim()) {
    // 미설정/공백 — 빈 파일 대신 404(크롤러가 부재로 인식).
    return new Response("ads.txt not configured", { status: 404 });
  }

  return new Response(adsTxt, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // 짧은 신선 캐시 + SWR — 설정 변경(태그 무효화) 반영 지연 최소화, stale 동안 백그라운드 재검증.
      "Cache-Control": "public, max-age=300, stale-while-revalidate=1800",
    },
  });
}
