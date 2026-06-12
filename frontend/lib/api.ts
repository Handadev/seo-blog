/*
 * 서버 컴포넌트용 백엔드 API 클라이언트 (M0 스캐폴딩).
 *
 * - 베이스 URL: INTERNAL_API_BASE (compose 네트워크에선 http://backend:8080,
 *   호스트 직접 실행 시 http://localhost:8080). 서버 전용 — 브라우저 번들 노출 금지.
 * - 캐시 태그 규약(seo-rendering §6.1)은 Next 의 "이전 캐싱 모델"(next.tags/revalidate)을
 *   사용한다. 태그별 무효화(revalidateTag)는 M6(T6.12)의 전제. 실제 태그 부여·화면 연동은
 *   M3(T3.5)에서 본격화한다. 여기서는 헬퍼 골격만 마련한다.
 */

const API_BASE = process.env.INTERNAL_API_BASE ?? "http://localhost:8080";

export interface ApiFetchOptions {
  /** Next 캐시 태그 — revalidateTag 무효화 대상 (seo-rendering §6.1) */
  tags?: string[];
  /** 시간 기반 ISR 재검증 주기(초). 미지정 시 Next 기본 동작 */
  revalidate?: number | false;
  /** no-store(동적 렌더) 강제 — search·view·admin 응답 등 */
  noStore?: boolean;
  /** 추가 헤더 */
  headers?: Record<string, string>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * 백엔드 GET 호출 후 JSON 파싱. 비-2xx 는 ApiError 로 던진다.
 * @param path "/api/..." 로 시작하는 경로
 */
export async function apiGet<T>(
  path: string,
  opts: ApiFetchOptions = {},
): Promise<T> {
  const url = `${API_BASE}${path}`;

  const next: { tags?: string[]; revalidate?: number | false } = {};
  if (opts.tags) next.tags = opts.tags;
  if (opts.revalidate !== undefined) next.revalidate = opts.revalidate;

  const res = await fetch(url, {
    headers: { Accept: "application/json", ...opts.headers },
    ...(opts.noStore ? { cache: "no-store" } : { next }),
  });

  if (!res.ok) {
    throw new ApiError(res.status, path, `GET ${path} → ${res.status}`);
  }
  return (await res.json()) as T;
}
