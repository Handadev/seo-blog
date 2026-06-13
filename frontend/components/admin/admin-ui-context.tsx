/*
 * 어드민 UI 상태 컨텍스트 (M6 — T6.15) — 테마·사이드바 접기.
 *
 * 공개 영역과 완전 분리:
 *  - 테마: localStorage 'admin-theme', .admin-root[data-admin-theme] 속성 토글
 *    (공개는 'ctd-theme' + html[data-theme]). 레퍼런스 admin.js 'wowadmin-theme' 패턴.
 *  - 사이드바 접기: localStorage 'admin-sb-collapsed', .app.collapsed 클래스.
 *
 * 셸 레이아웃이 AdminUIProvider 로 감싸고, Topbar 의 토글 버튼이 useAdminUI 로 제어한다.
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

export type AdminTheme = "light" | "dark";

interface AdminUIValue {
  theme: AdminTheme;
  toggleTheme: () => void;
  collapsed: boolean;
  toggleSidebar: () => void;
}

const THEME_KEY = "admin-theme";
const SB_KEY = "admin-sb-collapsed";

const AdminUIContext = createContext<AdminUIValue | null>(null);

/** .admin-root 에 data-admin-theme 를 반영한다(전역 html 미오염). */
function applyTheme(theme: AdminTheme) {
  if (typeof document === "undefined") return;
  const el = document.querySelector(".admin-root");
  if (el) el.setAttribute("data-admin-theme", theme);
}

export function AdminUIProvider({ children }: { children: ReactNode }) {
  // 초기값은 light — 마운트 후 localStorage 와 동기화(AdminThemeScript 가 first paint 처리).
  const [theme, setTheme] = useState<AdminTheme>("light");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    // 마운트 시 외부 시스템(localStorage)과 1회 동기화 — 서버/클라 초기 렌더는
    // 항상 기본값이라 hydration 안전. lazy init 으로는 SSR 불일치가 나므로
    // 이 effect 가 정석 패턴이다(react-hooks/set-state-in-effect 의미상 허용 케이스).
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const t = localStorage.getItem(THEME_KEY);
      if (t === "dark" || t === "light") setTheme(t);
      setCollapsed(localStorage.getItem(SB_KEY) === "1");
    } catch {
      // localStorage 접근 불가 — 기본값 유지.
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((cur) => {
      const next: AdminTheme = cur === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        /* noop */
      }
      return next;
    });
  }, []);

  const toggleSidebar = useCallback(() => {
    setCollapsed((cur) => {
      const next = !cur;
      try {
        localStorage.setItem(SB_KEY, next ? "1" : "0");
      } catch {
        /* noop */
      }
      return next;
    });
  }, []);

  return (
    <AdminUIContext value={{ theme, toggleTheme, collapsed, toggleSidebar }}>
      {children}
    </AdminUIContext>
  );
}

/** 어드민 UI 상태 훅. AdminUIProvider 밖에서 호출 시 throw. */
export function useAdminUI(): AdminUIValue {
  const ctx = useContext(AdminUIContext);
  if (!ctx) {
    throw new Error("useAdminUI must be used within <AdminUIProvider>");
  }
  return ctx;
}
