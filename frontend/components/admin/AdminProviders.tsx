/*
 * 관리자 클라이언트 프로바이더 묶음 (M6 — T6.15).
 *
 * (admin) 레이아웃(서버 컴포넌트)이 이 클라이언트 경계로 children 을 감싼다.
 * 순서: AdminUIProvider(테마·접기) → AuthProvider(세션) → ToastProvider(알림).
 * initialUser 는 서버에서 미리 로드한 사용자(선택) — 초기 플래시 방지용.
 */
"use client";

import type { ReactNode } from "react";
import { AdminUIProvider } from "./admin-ui-context";
import { AuthProvider } from "@/lib/admin/auth-context";
import { ToastProvider } from "./Toast";
import type { AdminUser } from "@/lib/admin";

export function AdminProviders({
  children,
  initialUser = null,
}: {
  children: ReactNode;
  initialUser?: AdminUser | null;
}) {
  return (
    <AdminUIProvider>
      <AuthProvider initialUser={initialUser}>
        <ToastProvider>{children}</ToastProvider>
      </AuthProvider>
    </AdminUIProvider>
  );
}
