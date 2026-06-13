/*
 * 공개 영역 로딩 스켈레톤 (screen-spec §6.3 — 카드/리스트 스켈레톤, 광고 슬롯 높이 예약).
 *
 * ISR 페이지는 대개 즉시 셸이 뜨지만, 재검증/동적 구간에서 잠깐 노출된다.
 * 광고 슬롯(.ad-rail·.ad-box·.ad-halfpage)은 빈 placeholder 로 높이를 예약해 CLS 를 막는다(NFR-1).
 * globals.css 를 건드리지 않도록 펄스 애니메이션은 이 파일 안의 <style> 로 격리한다.
 */

/** 펄스 블록 한 칸. */
function Bar({
  w = "100%",
  h = 14,
  mt = 0,
  br = 6,
}: {
  w?: number | string;
  h?: number;
  mt?: number;
  br?: number;
}) {
  return (
    <div
      className="sk-pulse"
      style={{ width: w, height: h, marginTop: mt, borderRadius: br }}
    />
  );
}

/** 피드 카드 스켈레톤 한 줄(썸네일 + 본문). */
function CardSkeleton() {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "120px 1fr",
        gap: 16,
        padding: "18px 0",
        borderTop: "1px solid var(--border)",
      }}
    >
      <div className="sk-pulse" style={{ aspectRatio: "4/3", borderRadius: 9 }} />
      <div>
        <Bar w={64} h={18} br={100} />
        <Bar w="90%" h={18} mt={12} />
        <Bar w="70%" h={18} mt={8} />
        <Bar w={120} h={12} mt={14} />
      </div>
    </div>
  );
}

export default function Loading() {
  return (
    <main className="wrap layout">
      {/* 좌측 광고 레일 — 높이 예약(스카이스크래퍼 160×600). */}
      <aside className="ad-rail">
        <div className="sk-pulse" style={{ width: 160, height: 600, borderRadius: 9 }} />
      </aside>

      {/* 본문 칼럼 스켈레톤. */}
      <div className="article-wrap">
        <Bar w={180} h={12} />
        <Bar w={90} h={22} mt={20} br={100} />
        <Bar w="100%" h={36} mt={16} />
        <Bar w="80%" h={36} mt={10} />
        <Bar w="60%" h={16} mt={18} />
        <div
          className="sk-pulse"
          style={{ aspectRatio: "16/9", borderRadius: 9, marginTop: 26 }}
        />
        <Bar w="100%" h={16} mt={26} />
        <Bar w="100%" h={16} mt={10} />
        <Bar w="92%" h={16} mt={10} />
        <Bar w="100%" h={16} mt={10} />
        <Bar w="84%" h={16} mt={10} />

        <div style={{ marginTop: 40 }}>
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>

      {/* 사이드바 — 광고/박스 높이 예약. */}
      <aside className="sidebar">
        <div className="sk-pulse" style={{ width: "100%", height: 250, borderRadius: 12 }} />
        <div
          className="sk-pulse"
          style={{ width: "100%", height: 220, borderRadius: 12 }}
        />
        <div
          className="sk-pulse"
          style={{ width: "100%", height: 600, borderRadius: 12 }}
        />
      </aside>

      <style>{`
        .sk-pulse {
          background: var(--surface-2);
          animation: skPulse 1.3s ease-in-out infinite;
        }
        @keyframes skPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </main>
  );
}
