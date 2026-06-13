/*
 * Ad 블록 (screen-spec §4.1 — 직접 판매 배너).
 *
 * 게재 기간(start/end, KST inclusive) 판정은 렌더 시점(Q-API-3). 기간 밖이면 호출측(page)이
 * 아예 렌더하지 않으므로 여기선 표시만 담당한다(이중 안전망으로 한 번 더 체크).
 * image 가 있으면 실제 배너(<a><img>)를, 없으면 format 에 맞는 placeholder 슬롯을 그린다.
 */
import Link from "next/link";
import {
  AdLeaderboard,
  AdInline,
  AdBox,
} from "@/components/public/ads/AdSlot";
import { type AdOpts, type AdFormat } from "./opts";
import { isAdActive } from "./adPeriod";

/** format → placeholder 슬롯(image 미지정 시). leaderboard=리더보드, infeed/inarticle=인라인, box=박스. */
function PlaceholderForFormat({ format }: { format: AdFormat }) {
  switch (format) {
    case "box":
      return <AdBox />;
    case "infeed":
    case "inarticle":
      return <AdInline />;
    case "leaderboard":
    default:
      return <AdLeaderboard />;
  }
}

/** 실제 배너 — 직접 판매 이미지 + 링크. nofollow/newtab 반영(기본 ON). */
function BannerImage({ opts }: { opts: AdOpts }) {
  // newtab(target=_blank)일 땐 역탭내빙·리퍼러 누출 방지로 noopener noreferrer 항상 포함.
  const rel = [
    "sponsored",
    opts.nofollow && "nofollow",
    opts.newtab && "noopener",
    opts.newtab && "noreferrer",
  ]
    .filter(Boolean)
    .join(" ");
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={opts.image}
      alt={opts.alt || opts.advertiser || "광고"}
      loading="lazy"
      style={{ display: "block", width: "100%", height: "auto", borderRadius: "var(--radius-sm)" }}
    />
  );
  return (
    <div className="ad" data-label="Advertisement">
      {opts.href ? (
        <Link
          href={opts.href}
          target={opts.newtab ? "_blank" : undefined}
          rel={rel}
        >
          {img}
        </Link>
      ) : (
        img
      )}
    </div>
  );
}

export function AdBlock({ opts }: { opts: AdOpts }) {
  // 이중 안전망 — page 에서 이미 필터하지만 여기서도 기간 밖이면 미노출.
  if (!isAdActive(opts.start, opts.end)) return null;

  return (
    <section>
      {opts.image ? (
        <BannerImage opts={opts} />
      ) : (
        <PlaceholderForFormat format={opts.format} />
      )}
    </section>
  );
}
