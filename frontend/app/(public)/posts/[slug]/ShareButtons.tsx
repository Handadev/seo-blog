"use client";
/*
 * 공유 버튼 (screen-spec §4.3 — 바이라인 .share: X 공유 · 링크 복사 토스트).
 *
 * 레퍼런스 article.html .share 의 두 .icon-btn(X·링크복사) 마크업을 재현한다.
 * - X: 현재 URL + 제목으로 트위터 인텐트 새 창.
 * - 링크 복사: clipboard 복사 후 짧은 토스트("링크가 복사되었습니다").
 * 클라이언트 전용(window·navigator 접근). 본문 렌더에는 영향 없음.
 */
import { useCallback, useState } from "react";

function XShareIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M18.9 2H22l-7.2 8.3L23.3 22h-6.6l-5.2-6.8L5.6 22H2.4l7.7-8.8L1 2h6.8l4.7 6.2L18.9 2z" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
    </svg>
  );
}

export function ShareButtons({ title }: { title: string }) {
  const [toast, setToast] = useState(false);

  const shareX = useCallback(() => {
    const url = window.location.href;
    const intent = `https://twitter.com/intent/tweet?url=${encodeURIComponent(
      url,
    )}&text=${encodeURIComponent(title)}`;
    window.open(intent, "_blank", "noopener,noreferrer");
  }, [title]);

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // clipboard 권한 거부 등 — 토스트만 생략하고 조용히 무시.
      return;
    }
    setToast(true);
    window.setTimeout(() => setToast(false), 1800);
  }, []);

  return (
    <div className="share" style={{ position: "relative" }}>
      <button className="icon-btn" aria-label="X에 공유" onClick={shareX}>
        <XShareIcon />
      </button>
      <button className="icon-btn" aria-label="링크 복사" onClick={copyLink}>
        <LinkIcon />
      </button>
      {toast && (
        <span
          role="status"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            whiteSpace: "nowrap",
            background: "var(--text)",
            color: "var(--surface)",
            fontSize: 12.5,
            fontWeight: 600,
            padding: "6px 10px",
            borderRadius: "var(--radius-sm)",
            boxShadow: "var(--shadow)",
            zIndex: 20,
          }}
        >
          링크가 복사되었습니다
        </span>
      )}
    </div>
  );
}
