/*
 * 홈 블록 디스패처 (screen-spec §4.1).
 *
 * HomeLayoutBlock 1개를 받아 노출 판정 → opts 파싱 → 해당 블록 컴포넌트로 위임한다.
 *  - enabled=false 면 미노출(렌더 시점 판정).
 *  - ad 블록은 게재 기간(start/end, KST inclusive) 밖이면 미노출(Q-API-3).
 *  - 데이터 fetch 실패는 블록 단위로 격리(한 블록이 죽어도 홈 전체는 유지, §4.1 위젯 폴백).
 *    실패 시 해당 블록만 생략한다.
 */
import type { HomeLayoutBlock } from "@/lib/types";
import { HeroBlock } from "./HeroBlock";
import { FeedBlock } from "./FeedBlock";
import { GridBlock } from "./GridBlock";
import { CategoryBlock } from "./CategoryBlock";
import { RankingBlock } from "./RankingBlock";
import { AdBlock } from "./AdBlock";
import { NewsletterBlock } from "./NewsletterBlock";
import {
  parseHero,
  parseFeed,
  parseGrid,
  parseCategory,
  parseRanking,
  parseAd,
  parseNewsletter,
} from "./opts";
import { isAdActive } from "./adPeriod";

/** 블록 1개가 현재 렌더 시점에 노출 대상인지(enabled + ad 기간). */
export function isBlockVisible(block: HomeLayoutBlock): boolean {
  if (!block.enabled) return false;
  if (block.type === "ad") {
    const ad = parseAd(block.opts);
    return isAdActive(ad.start, ad.end);
  }
  return true;
}

/**
 * opts 를 파싱해 해당 블록의 렌더 결과(노드)를 만든다. 데이터 fetch 블록은 await.
 * async 블록을 직접 호출/await 하므로, fetch 실패가 이 함수 안에서 던져진다 → 호출측이 격리.
 * 미지원 타입은 null.
 */
async function renderBlock(
  block: HomeLayoutBlock,
): Promise<React.ReactNode> {
  switch (block.type) {
    case "hero":
      return HeroBlock({ opts: parseHero(block.opts) });
    case "feed":
      return FeedBlock({ opts: parseFeed(block.opts) });
    case "grid":
      return GridBlock({ opts: parseGrid(block.opts) });
    case "category":
      return CategoryBlock({ opts: parseCategory(block.opts) });
    case "ranking":
      return RankingBlock({ opts: parseRanking(block.opts) });
    case "ad":
      return <AdBlock opts={parseAd(block.opts)} />;
    case "newsletter":
      return <NewsletterBlock opts={parseNewsletter(block.opts)} />;
    default:
      return null;
  }
}

/**
 * 블록 단위 렌더 + 에러 격리.
 * 데이터 fetch 블록을 직접 await 하므로, 실패하면 여기서 잡아 빈 자리로 폴백한다.
 * (한 블록 실패가 홈 전체를 무너뜨리지 않게 — §4.1 위젯 폴백.)
 */
export async function BlockRenderer({ block }: { block: HomeLayoutBlock }) {
  if (!isBlockVisible(block)) return null;
  try {
    return await renderBlock(block);
  } catch {
    return null;
  }
}
