/*
 * 관리자 앱 셸 (M6 — T6.15). 사이드바 + 메인 컬럼 레이아웃.
 *
 * .app(grid: sidebar | main) 을 구성하고 useAdminUI().collapsed 로 .collapsed 를 토글한다.
 * children 은 메인 컬럼(.main) 안에 들어간다 — 보통 <Topbar/> + <div className="page-body">.
 *
 * 사용(페이지 또는 페이지 그룹 레이아웃):
 *   <AdminShell>
 *     <Topbar title="대시보드" />
 *     <div className="page-body">…</div>
 *   </AdminShell>
 *
 * 인증 컨텍스트는 (admin) 그룹 레이아웃이 제공하므로 여기선 Sidebar 가 useAuth 를 쓴다.
 */
"use client";

import type { ReactNode } from "react";
import { useAdminUI } from "./admin-ui-context";
import { Sidebar } from "./Sidebar";

export function AdminShell({ children }: { children: ReactNode }) {
  const { collapsed } = useAdminUI();
  return (
    <div className={`app${collapsed ? " collapsed" : ""}`}>
      <Sidebar />
      <div className="main">{children}</div>
    </div>
  );
}
