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
 *
 * M26(유입 통계 §8-A): 유입 출처를 `?ref=`로 함께 보낸다. 백엔드가 요청의 `Referer` 헤더를 읽을
 * 수는 없다 — 이 POST는 글 페이지가 이미 로드된 뒤 나가므로 헤더의 값은 "사용자가 타고 온 출처"가
 * 아니라 "현재 글 URL"이고, 그러면 모든 유입이 (internal)로 기록된다. `document.referrer`만이 이
 * 문서 도달 직전 페이지를 준다. 값은 백엔드가 정규화·검증·상한 처리하므로(위조 가능 입력 전제)
 * 여기서는 가공하지 않고 원문을 인코딩해 넘긴다.
 *
 * ⚠️ `document.referrer`는 문서당 1회만 유효하다(M26 H-1). Document 속성이라 App Router의
 * 클라이언트 사이드 이동(PostCard·RankList의 next/link)에서는 새 Document가 안 생겨 값이 갱신되지
 * 않는다. 최초 진입값을 그대로 재사용하면 "구글 → 글A → (내부이동) 글B·C·D"가 전부 구글 SEARCH로
 * 집계되고 INTERNAL이 사실상 0이 된다 — 첫 유입원이 세션 페이지뷰 수만큼 부풀려져 "이 글은 검색
 * 80%"가 정확히 그 지점에서 틀린다. 그래서 최초 1회만 소비하고(모듈 스코프 플래그, 하드 로드마다
 * 리셋), 이후 조회는 자기 origin을 보내 백엔드가 (internal)로 분류하게 한다.
 * 본문 내부 링크(M10 post-link)는 살균된 raw <a>라 하드 내비게이션 → document.referrer가 정상
 * 갱신되므로 이 경로와 무관하게 (internal)로 잡힌다.
 *
 * 빈 문자열(직접 방문·북마크·referrer 차단)이면 파라미터를 생략 → 백엔드가 (direct)로 분류.
 */
import { useEffect, useRef, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

/**
 * 이 Document에서 `document.referrer`를 아직 안 썼는가. 모듈 스코프라 클라이언트 사이드 이동
 * 사이에는 유지되고, 하드 로드(새 Document)마다 모듈이 재평가되며 true로 리셋된다.
 * 실제 전송 시점에만 소비한다 — 디바운스로 요청을 건너뛰는 경우 다음 조회가 쓸 수 있게.
 */
let documentReferrerUnused = true;

/** 이번 조회에 실을 출처. 최초 1회는 실제 referrer, 이후 내부 이동은 자기 origin(→ INTERNAL). */
function takeReferrer(): string {
  if (typeof document === "undefined") return "";
  if (documentReferrerUnused) {
    documentReferrerUnused = false;
    return document.referrer;
  }
  // 자기 origin → 백엔드 ReferrerClassifier가 app.site.url 호스트와 일치 판정 → (internal).
  // www 유무는 백엔드 normalize가 흡수한다.
  return window.location.origin;
}

export function ViewCount({ slug }: { slug: string }) {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  // StrictMode(dev) 이중 마운트·재실행 시 중복 POST 방지(같은 slug 1회만).
  const requested = useRef<string | null>(null);

  useEffect(() => {
    if (requested.current === slug) return;
    requested.current = slug;

    const controller = new AbortController();
    // 최초 1회만 document.referrer, 이후 내부 이동은 자기 origin(H-1). "" 면 파라미터 생략 → (direct).
    const referrer = takeReferrer();
    const refQuery = referrer ? `?ref=${encodeURIComponent(referrer)}` : "";

    fetch(`${API_BASE}/api/posts/${encodeURIComponent(slug)}/view${refQuery}`, {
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
