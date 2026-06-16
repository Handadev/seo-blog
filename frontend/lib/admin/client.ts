/*
 * 관리자 API 코어 클라이언트 (M6 — T6.15).
 *
 * 브라우저(클라이언트 컴포넌트) 전용 — same-origin `/api/admin/*` 호출.
 * Next 의 rewrite/프록시를 통해 백엔드로 전달된다(공개 lib/api.ts 의 서버 전용
 * INTERNAL_API_BASE 경로와 별개). 따라서 절대 URL 이 아닌 상대 경로를 쓴다.
 *
 * 핵심 동작(api-spec §1·§3·§5):
 *  - CSRF double-submit: 상태변경(POST/PUT/DELETE)에 한해 `csrf_token` 쿠키값을
 *    `X-CSRF-Token` 헤더로 복사한다. 인증 경로(/auth/**)는 제외(CSRF 미적용).
 *  - 401(UNAUTHENTICATED): /auth 경로가 아니면 /api/admin/auth/refresh 를 1회
 *    자동 시도하고, 성공 시 갱신된 csrf 쿠키를 반영해 원요청을 1회 재시도한다.
 *  - 에러: 비-2xx 는 {error:{code,message,fields?}} 를 파싱해 AdminApiError 로 던진다.
 *  - 쿠키 전송: credentials:"include"(same-origin 이지만 명시).
 */

import type { AdminErrorBody, AdminErrorCode } from "./types";

/** CSRF 쿠키명 — security-spec §3.3. 백엔드가 non-HttpOnly 로 내려 JS 가 읽는다. */
const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "X-CSRF-Token";

/** 인증 경로 — CSRF 미적용 + 401 자동 refresh 미적용. */
const AUTH_PREFIX = "/api/admin/auth";

/**
 * 세션 만료 핸들러 — 401 후 refresh 까지 실패(만료·409 재사용탐지로 체인 폐기)했을 때
 * 호출된다. auth-context 가 마운트 시 등록(signOut + /admin/login 리다이렉트)한다.
 * 미등록 시 no-op(SSR·테스트). 핸들러 내부에서 throw 해도 원요청 에러 전파는 막지 않는다.
 */
let onAuthExpired: (() => void) | null = null;

/** auth-context 가 세션 만료 처리기를 등록한다. 해제하려면 null 전달. */
export function setAuthExpiredHandler(handler: (() => void) | null): void {
  onAuthExpired = handler;
}

/** 비-2xx 응답을 표현하는 에러. status·code·message·fields 를 노출한다. */
export class AdminApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: AdminErrorCode,
    message: string,
    public readonly fields?: Record<string, string>,
    /** RATE_LIMITED 시 Retry-After 헤더(초). */
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "AdminApiError";
  }
}

/** document.cookie 에서 쿠키값을 읽는다(브라우저 전용). 없으면 null. */
function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const c = part.trim();
    if (c.startsWith(prefix)) {
      return decodeURIComponent(c.slice(prefix.length));
    }
  }
  return null;
}

export interface AdminFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON 직렬화할 본문. FormData 면 body 로 직접 전달(아래). */
  json?: unknown;
  /** multipart 등 raw 본문(FormData). json 과 동시 사용 금지. */
  body?: BodyInit;
  /** 추가 헤더. */
  headers?: Record<string, string>;
  /** GET 캐시 회피 — 목록·통계는 항상 최신(no-store). 기본 true. */
  noStore?: boolean;
  /** 내부용 — 401 자동 refresh 재시도 여부(무한루프 방지). 기본 true. */
  _retryOnUnauthorized?: boolean;
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** 비-2xx 응답을 AdminApiError 로 변환해 던진다. */
async function throwApiError(res: Response): Promise<never> {
  let code: AdminErrorCode = "VALIDATION_FAILED";
  let message = `${res.status} ${res.statusText}`;
  let fields: Record<string, string> | undefined;
  try {
    const data = (await res.json()) as Partial<AdminErrorBody>;
    if (data?.error) {
      code = data.error.code ?? code;
      message = data.error.message ?? message;
      fields = data.error.fields;
    }
  } catch {
    // JSON 본문 없음 — 상태코드 기반 기본 메시지 유지.
  }
  const retryHeader = res.headers.get("Retry-After");
  const retryAfter = retryHeader ? Number(retryHeader) : undefined;
  throw new AdminApiError(res.status, code, message, fields, retryAfter);
}

/**
 * 관리자 API 호출 코어. JSON 응답을 파싱해 반환한다.
 * 204(No Content)·빈 본문은 undefined 로 반환(호출측에서 void 처리).
 *
 * @param path "/api/admin/..." 상대 경로
 */
export async function adminFetch<T>(
  path: string,
  opts: AdminFetchOptions = {},
): Promise<T> {
  const method = opts.method ?? "GET";
  const isAuthPath = path.startsWith(AUTH_PREFIX);
  const retryOnUnauthorized = opts._retryOnUnauthorized ?? true;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...opts.headers,
  };

  // 본문 직렬화 — json 이면 JSON, body(FormData) 면 그대로(Content-Type 자동).
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.body !== undefined) {
    body = opts.body;
  }

  // CSRF double-submit — 상태변경 + 비인증 경로에만.
  if (MUTATING.has(method) && !isAuthPath) {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) headers[CSRF_HEADER] = csrf;
  }

  const res = await fetch(path, {
    method,
    headers,
    body,
    credentials: "include",
    cache: opts.noStore === false ? "default" : "no-store",
  });

  // 401 → refresh 1회 시도 후 원요청 재시도(인증 경로 제외).
  if (
    res.status === 401 &&
    retryOnUnauthorized &&
    !isAuthPath
  ) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return adminFetch<T>(path, { ...opts, _retryOnUnauthorized: false });
    }
    // refresh 실패 — 세션 만료(또는 409 재사용탐지로 체인 폐기). 강제 로그아웃 유도
    // 후 원래 401 을 전파한다(호출측 catch 가 추가 처리할 수 있게).
    try {
      onAuthExpired?.();
    } catch {
      // 핸들러 오류는 원요청 에러 전파를 막지 않는다.
    }
  }

  if (!res.ok) {
    return throwApiError(res);
  }

  // 204 또는 빈 본문 → undefined.
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

/**
 * access 만료 시 refresh_token 쿠키로 새 access/refresh/csrf 를 재발급한다.
 * 성공하면 true(재발급된 csrf 쿠키는 응답 Set-Cookie 로 자동 갱신됨).
 * refresh 자체가 실패(401/409 재사용탐지 등)하면 false — 호출측이 로그인 만료로 처리.
 */
async function tryRefresh(): Promise<boolean> {
  try {
    const res = await fetch(`${AUTH_PREFIX}/refresh`, {
      method: "POST",
      headers: { Accept: "application/json" },
      credentials: "include",
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}
