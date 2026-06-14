/*
 * 발행 글 검색 훅 (M10 — 내부 글 링크 검색 모달·`[[` 팝업 공용).
 *
 * postsApi.listPosts({ q, status: "PUBLISHED", sort: "latest" }) 를 디바운스 호출한다.
 * 모달(키 입력)·인라인 팝업(`[[` 질의) 양쪽에서 같은 검색 로직을 쓴다.
 *
 * - q 가 바뀌면 250ms 디바운스 후 조회. 직전 요청은 AbortController 로 취소.
 * - 빈 q 도 조회한다(최근 발행 순 기본 목록 — 레퍼런스 "최근 발행 순").
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { postsApi, AdminApiError } from "@/lib/admin";
import type { AdminPostSummary } from "@/lib/admin";

const DEBOUNCE_MS = 250;
const PAGE_SIZE = 8;

export interface PostSearchState {
  items: AdminPostSummary[];
  loading: boolean;
  error: string | null;
}

/**
 * 발행 글 검색. enabled=false 면(팝업/모달 닫힘) 조회를 멈추고 상태를 비운다.
 */
export function usePostSearch(query: string, enabled: boolean): PostSearchState {
  const [state, setState] = useState<PostSearchState>({
    items: [],
    loading: false,
    error: null,
  });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) {
      abortRef.current?.abort();
      // 비활성(팝업/모달 닫힘) — 검색 상태를 초기화. 외부 시스템(API) 동기화 effect 이므로
      // 동기 setState 가 의도된 동작이다.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ items: [], loading: false, error: null });
      return;
    }

    setState((s) => ({ ...s, loading: true, error: null }));
    const timer = setTimeout(() => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      postsApi
        .listPosts({
          q: query.trim() || undefined,
          status: "PUBLISHED",
          sort: "latest",
          size: PAGE_SIZE,
        })
        .then((page) => {
          if (ctrl.signal.aborted) return;
          setState({ items: page.content, loading: false, error: null });
        })
        .catch((err) => {
          if (ctrl.signal.aborted) return;
          const msg =
            err instanceof AdminApiError ? err.message : "검색에 실패했습니다";
          setState({ items: [], loading: false, error: msg });
        });
    }, DEBOUNCE_MS);

    // 언마운트·재실행 시 대기 타이머 해제 + in-flight 요청 취소(네트워크 낭비 방지).
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [query, enabled]);

  return state;
}
