/*
 * 랭킹 섬 갱신 주기 — 관리자 cache_config.rankingMaxAge(공개 설정)에서 읽는다.
 *
 * 서버 컴포넌트(랭킹 위젯 부모)가 호출해 RankingIsland 의 refreshSeconds 로 넘긴다.
 * revalidate:false 로 가져와(라우트를 짧은 주기로 pin 하지 않음) 'settings' 태그 무효화(설정 저장)에만
 * 갱신된다. fetch 실패는 기본값 300 으로 graceful degrade(랭킹 위젯 누락/홈 다운 방지).
 */
import { getPublicSettings } from "./api";

const DEFAULT_RANKING_REFRESH = 300;

export async function rankingRefreshSeconds(): Promise<number> {
  try {
    const settings = await getPublicSettings({ revalidate: false });
    return settings.cacheConfig?.rankingMaxAge ?? DEFAULT_RANKING_REFRESH;
  } catch {
    return DEFAULT_RANKING_REFRESH;
  }
}
