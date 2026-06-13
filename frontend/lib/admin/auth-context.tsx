/*
 * 관리자 인증 컨텍스트/훅 (M6 — T6.15).
 *
 * 쿠키 기반 세션 — 마운트 시 GET /api/admin/me 로 현재 사용자를 확인한다.
 * (미들웨어 proxy 가 access_token 서명·만료를 표면 검증하지만, 권위 검증과
 *  사용자 정보 로드는 여기서 me 호출로 수행한다 — S-3 하이브리드.)
 *
 * 노출:
 *  - user: 현재 사용자(null = 미인증/로딩중)
 *  - status: "loading" | "authenticated" | "unauthenticated"
 *  - isSuperAdmin: 사이드바 "관리" 그룹 권한 필터용
 *  - refresh(): me 재조회(프로필 수정 후 등)
 *  - signOut(): 로그아웃 + /admin/login 이동
 *
 * 로그인 화면 워커는 인증 성공 후 setUser(또는 refresh)로 컨텍스트를 갱신한다.
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { authApi, meApi, AdminApiError } from "@/lib/admin";
import { setAuthExpiredHandler } from "./client";
import type { AdminUser } from "@/lib/admin";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: AdminUser | null;
  status: AuthStatus;
  /** SUPER_ADMIN 여부 — 사이드바 "관리" 그룹 노출 게이트. */
  isSuperAdmin: boolean;
  /** me 재조회 — 프로필 변경 후 컨텍스트 동기화. */
  refresh: () => Promise<void>;
  /** 인증 성공 직후 컨텍스트에 사용자를 주입(로그인 화면용). */
  setUser: (user: AdminUser) => void;
  /** 로그아웃 + 로그인 화면 이동. */
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  /** 서버에서 미리 로드한 사용자(있으면 초기 플래시 방지). */
  initialUser = null,
}: {
  children: ReactNode;
  initialUser?: AdminUser | null;
}) {
  const router = useRouter();
  const [user, setUserState] = useState<AdminUser | null>(initialUser);
  const [status, setStatus] = useState<AuthStatus>(
    initialUser ? "authenticated" : "loading",
  );

  const loadMe = useCallback(async () => {
    try {
      const me = await meApi.getMe();
      setUserState(me);
      setStatus("authenticated");
    } catch (err) {
      // 401 등 — 미인증으로 처리(미들웨어가 리다이렉트하지만 클라이언트 상태도 정합).
      if (err instanceof AdminApiError && err.status === 401) {
        setUserState(null);
        setStatus("unauthenticated");
      } else {
        // 네트워크 등 일시 오류 — 미인증으로 두되 user 는 유지하지 않는다.
        setUserState(null);
        setStatus("unauthenticated");
      }
    }
  }, []);

  useEffect(() => {
    // 마운트 시 외부 시스템(쿠키 세션)을 GET /api/admin/me 로 1회 구독.
    // loadMe 는 async — setState 는 await 이후 비동기로 일어난다(정석 패턴).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initialUser) void loadMe();
  }, [initialUser, loadMe]);

  const setUser = useCallback((u: AdminUser) => {
    setUserState(u);
    setStatus("authenticated");
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // 로그아웃 실패해도 클라이언트 세션은 비운다.
    }
    setUserState(null);
    setStatus("unauthenticated");
    router.replace("/admin/login");
  }, [router]);

  // 세션 만료 강제 로그아웃 — adminFetch 가 401 후 refresh 실패(만료·409 재사용탐지)
  // 시 호출한다. 서버 logout 호출은 생략(이미 체인 폐기됨) — 클라 세션만 정리하고
  // /admin/login 으로 이동. router.replace 는 SPA 네비라 하드 리로드 없음.
  useEffect(() => {
    const handler = () => {
      setUserState(null);
      setStatus("unauthenticated");
      router.replace("/admin/login");
    };
    setAuthExpiredHandler(handler);
    return () => setAuthExpiredHandler(null);
  }, [router]);

  const value: AuthContextValue = {
    user,
    status,
    isSuperAdmin: user?.role === "SUPER_ADMIN",
    refresh: loadMe,
    setUser,
    signOut,
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

/** 인증 컨텍스트 훅. AuthProvider 밖에서 호출 시 throw. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within <AuthProvider>");
  }
  return ctx;
}
