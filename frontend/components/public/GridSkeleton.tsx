/*
 * 목록 그리드 스켈레톤 — category/reviews/tag 의 <Suspense> 폴백.
 *
 * 쉘(히어로·레일·사이드바)은 정적 프리렌더되고, searchParams 의존 그리드만 이 폴백으로
 * 잠깐 대체된다. 그리드 카드 높이를 예약해 CLS 를 막는다(NFR-1). globals.css 오염을 피해
 * 펄스 애니메이션은 이 파일 안 <style> 로 격리한다(loading.tsx 와 동일 .sk-pulse 규약).
 */

/** 카드 한 칸 스켈레톤(썸네일 + 텍스트 줄). */
function GCardSkeleton() {
  return (
    <div>
      <div
        className="sk-pulse"
        style={{ aspectRatio: "16/9", borderRadius: 10 }}
      />
      <div
        className="sk-pulse"
        style={{ width: 64, height: 18, borderRadius: 100, marginTop: 14 }}
      />
      <div
        className="sk-pulse"
        style={{ width: "92%", height: 18, borderRadius: 6, marginTop: 12 }}
      />
      <div
        className="sk-pulse"
        style={{ width: "70%", height: 18, borderRadius: 6, marginTop: 8 }}
      />
    </div>
  );
}

/** 목록 본문 그리드 자리(4칸). */
export function GridSkeleton() {
  return (
    <div>
      <div className="grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <GCardSkeleton key={i} />
        ))}
      </div>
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
    </div>
  );
}
