/*
 * 광고 슬롯 6종 + Taboola (screen-spec §3.6).
 *
 * 자리만 예약하는 placeholder 다 — 실제 광고 코드는 추후 site_setting 주입(14장).
 * CLS 방지(NFR-1): 각 슬롯의 min-height/aspect-ratio 는 globals.css .ad-* 가 고정한다.
 * 마크업은 레퍼런스 .ad 구조(data-label + .ad-inner > .ad-net/.ad-size)를 따른다.
 */
import Link from "next/link";

interface AdProps {
  /** 좌상단 라벨(globals.css ::before content). */
  label?: string;
  /** 광고 네트워크 표기. */
  net?: string;
  /** 규격 설명. */
  size: string;
  /** 추가 클래스(예: 인라인 마진). */
  className?: string;
}

/** 공통 ad 박스 — variant 클래스 + 내부 placeholder 텍스트. */
function Ad({
  variant,
  label = "Advertisement",
  net = "Google AdSense",
  size,
  className = "",
}: AdProps & { variant: string }) {
  const cls = ["ad", variant, className].filter(Boolean).join(" ");
  return (
    <div className={cls} data-label={label}>
      <div className="ad-inner">
        <div className="ad-net">{net}</div>
        <div className="ad-size">{size}</div>
      </div>
    </div>
  );
}

/** 헤더 하단 리더보드 — 970×90 / 728×90 / 320×100. wrap 패딩은 호출측. */
export function AdLeaderboard(props?: Partial<AdProps>) {
  return (
    <Ad
      variant="ad-leaderboard"
      size="반응형 디스플레이 광고 · 970×90 / 728×90 / 320×100"
      {...props}
    />
  );
}

/** 좌측 레일 스카이스크래퍼 — 160×600 (PC 전용). */
export function AdSkyscraper(props?: Partial<AdProps>) {
  return <Ad variant="ad-skyscraper" size="스카이스크래퍼 · 160×600" {...props} />;
}

/** 피드/본문 중간 인라인 — 인피드/인아티클 반응형. */
export function AdInline(props?: Partial<AdProps>) {
  return (
    <Ad variant="ad-inline" size="인아티클 디스플레이 · 336×280" {...props} />
  );
}

/** 사이드바 사각형 박스 — 300×250. */
export function AdBox(props?: Partial<AdProps>) {
  return <Ad variant="ad-box" size="사이드바 사각형 · 300×250" {...props} />;
}

/** 사이드바 하프페이지 — 300×600(모바일에서 globals.css 가 숨김). */
export function AdHalfpage(props?: Partial<AdProps>) {
  return <Ad variant="ad-halfpage" size="하프페이지 · 300×600" {...props} />;
}

/** 모바일 하단 sticky 앵커 — 320×50. */
export function AdStickyFoot(props?: Partial<AdProps>) {
  return (
    <Ad
      variant="ad-sticky-foot"
      net="Google AdSense · 모바일 앵커"
      size="320×50"
      {...props}
    />
  );
}

/** Taboola 추천 위젯 placeholder — 본문/피드 하단. */
export function TaboolaWidget() {
  const items = [
    { spon: "광고 · 카라이프", title: "중고차 살 때 90%가 놓치는 체크포인트 7" },
    { spon: "광고 · 테크딜", title: "개발자가 추천하는 가성비 모니터 TOP5" },
    { spon: "광고 · 보험비교", title: "자동차 보험료, 이렇게 비교하면 연 30만원 아낀다" },
    { spon: "광고 · 스마트라이프", title: "구형 스마트폰, 버리지 말고 이렇게 활용하세요" },
  ];
  return (
    <section className="taboola">
      <div className="tb-head">
        <h2>당신이 좋아할 만한 콘텐츠</h2>
        <span className="tb-by">
          by <b>Taboola</b>
        </span>
      </div>
      <div className="tb-grid">
        {items.map((it, i) => (
          <div className="tb-item" key={i}>
            <div className="ph ratio-16-9" />
            <div className="tb-spon">{it.spon}</div>
            <h4>
              <Link href="#">{it.title}</Link>
            </h4>
          </div>
        ))}
      </div>
    </section>
  );
}
