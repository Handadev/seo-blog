/*
 * 통계 영역별 데이터 훅 (M26). 각 영역이 자기 파라미터로 독립 조회한다 —
 * deps 가 바뀌면 재조회, retry() 로 해당 영역만 재시도(design-brief §4·§6).
 * 앞선 요청은 alive 플래그로 무효화(파라미터 연타 시 늦게 온 응답이 최신을 덮지 않게).
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AdminApiError } from "@/lib/admin/client";

export interface StatsResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

export function useStatsResource<T>(
  fetcher: () => Promise<T>,
  deps: readonly unknown[],
  fallbackMessage = "불러오지 못했습니다",
): StatsResource<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  // 최신 fetcher 를 ref 로 미러링 — deps 배열만으로 재조회를 통제(fetcher 참조 변화 무시).
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetcherRef.current().then(
      (d) => {
        if (!alive) return;
        setData(d);
        setLoading(false);
      },
      (e) => {
        if (!alive) return;
        setError(e instanceof AdminApiError ? e.message : fallbackMessage);
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return { data, loading, error, retry };
}
