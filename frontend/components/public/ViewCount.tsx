"use client";
/*
 * 조회수 동적 섬 (T5.3 · seo-rendering §7 · screen-spec §4.3).
 *
 * base_concept 7.5 "정적 페이지 + 동적 섬": 글 상세는 ISR로 박혀 캐시 시간이 길어도,
 * 조회수만 이 클라이언트 컴포넌트가 마운트 시 1회 `POST /api/posts/{slug}/view`(증가+최신값)
 * 로 직접 fetch → 캐시와 무관하게 항상 최신. ⚠️ "조회수 변경→revalidate" 안티패턴 금지
 * (서버 무효화 호출 없음 — 클라이언트 fetch 만).
 *
 * fetch 경로(I-9): `${NEXT_PUBLIC_API_BASE ?? ''}/api/posts/{slug}/view`.
 *  - prod: NEXT_PUBLIC_API_BASE 미설정 → 상대경로 → nginx → WebFlux 백엔드(same-origin).
 *  - dev:  NEXT_PUBLIC_API_BASE=http://localhost:8080 (백엔드 CORS 가 localhost:3000 허용).
 *  Next route handler 를 /api/* 아래 두지 않는다(nginx 가 외부 /api/* 를 전부 백엔드로 보냄).
 *
 * 응답: { slug, viewCount } → toLocaleString 표시. 로드 전엔 고정폭 placeholder(minWidth 4ch·
 * inline-block)로 CLS 방지. 실패 시 숫자 숨김/대시("—") + console 경고만(본문 무영향, §4.3 에러).
 */
import { useEffect, useRef, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

export function ViewCount({ slug }: { slug: string }) {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  // StrictMode(dev) 이중 마운트·재실행 시 중복 POST 방지(같은 slug 1회만).
  const requested = useRef<string | null>(null);

  useEffect(() => {
    if (requested.current === slug) return;
    requested.current = slug;

    const controller = new AbortController();
    fetch(`${API_BASE}/api/posts/${encodeURIComponent(slug)}/view`, {
      method: "POST",
      cache: "no-store",
      // HttpOnly 디바운스 쿠키 왕복(dev cross-origin localhost:3000→8080,
      // 백엔드 CORS allowCredentials(true)). prod same-origin 에도 무해.
      credentials: "include",
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`view ${res.status}`);
        return res.json() as Promise<{ slug: string; viewCount: number }>;
      })
      .then((data) => setCount(data.viewCount))
      .catch((err) => {
        if (controller.signal.aborted) return;
        // 본문에는 영향 없음 — 숫자만 대시로 두고 경고만 남긴다.
        setFailed(true);
        console.warn("[ViewCount] fetch 실패:", err);
      });

    return () => controller.abort();
  }, [slug]);

  const label =
    count !== null ? count.toLocaleString() : failed ? "—" : "";

  return (
    <span className="views" title="조회수">
      조회{" "}
      <span
        style={{ minWidth: "4ch", display: "inline-block" }}
        aria-live="polite"
      >
        {label}
      </span>
    </span>
  );
}
