"use client";
/*
 * 공개 영역 에러 바운더리 (screen-spec §6.3 — 에러 바운더리 + ISR 폴백).
 *
 * 서버 렌더가 던진 런타임 에러(예: 백엔드 5xx)를 잡아 안내 + 재시도 UI 로 폴백한다.
 * NFR-8(읽기 가용성): 이미 프리렌더된 ISR 페이지는 백엔드 중지와 무관하게 캐시에서
 * 계속 서빙되므로, 이 바운더리는 캐시 미스/재검증 실패 같은 런타임 실패에만 노출된다.
 * 에러 바운더리는 클라이언트 컴포넌트여야 한다(Next file-convention).
 */
import { useEffect } from "react";
import Link from "next/link";

export default function PublicError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    // 운영 환경에선 digest 만 노출 — 상세는 서버 로그와 대조.
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    } else if (error.digest) {
      console.error(`error digest: ${error.digest}`);
    }
  }, [error]);

  return (
    <main
      className="wrap"
      style={{
        paddingBlock: "72px 90px",
        maxWidth: 560,
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: 24, margin: "0 0 10px" }}>
        콘텐츠를 불러오지 못했습니다
      </h1>
      <p style={{ color: "var(--text-muted)", margin: "0 0 24px" }}>
        일시적인 오류일 수 있어요. 잠시 후 다시 시도해 주세요.
      </p>
      <div
        style={{
          display: "flex",
          gap: 10,
          justifyContent: "center",
          flexWrap: "wrap",
        }}
      >
        <button className="btn" onClick={() => unstable_retry()}>
          다시 시도
        </button>
        <Link className="btn ghost" href="/">
          홈으로
        </Link>
      </div>
    </main>
  );
}
