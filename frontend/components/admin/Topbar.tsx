/*
 * 관리자 상단바 (M6 — T6.15). screen-spec §5.0.
 *
 * [사이드바 접기] · 제목(+dirty dot) · breadcrumb · (우측) 어드민 테마 토글 · 액션 슬롯.
 * 페이지 워커는 <Topbar title="…" breadcrumb={…} dirty={dirty} actions={<>…</>}/> 로 쓴다.
 * 테마 토글은 useAdminUI(공개 테마와 분리). 접기 토글도 useAdminUI.
 */
"use client";

import type { ReactNode } from "react";
import { useAdminUI } from "./admin-ui-context";
import { IconMenu, IconSun, IconMoon } from "./icons";

export interface TopbarProps {
  title?: ReactNode;
  /** breadcrumb 텍스트(제목 아래 작은 줄). */
  breadcrumb?: ReactNode;
  /** 미저장 변경 표시 점. */
  dirty?: boolean;
  /** 우측 액션 영역(미리보기/저장/발행 등). */
  actions?: ReactNode;
}

export function Topbar({ title, breadcrumb, dirty, actions }: TopbarProps) {
  const { toggleSidebar, toggleTheme } = useAdminUI();

  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-btn bare"
        aria-label="사이드바 접기"
        onClick={toggleSidebar}
      >
        <IconMenu />
      </button>

      {(title || breadcrumb) && (
        <div>
          {title && (
            <div className="flex items-center gap-8">
              <span className="page-title">{title}</span>
              {dirty && (
                <span
                  className="dirty-dot"
                  title="저장되지 않은 변경"
                  aria-label="저장되지 않은 변경"
                />
              )}
            </div>
          )}
          {breadcrumb && <div className="crumbs">{breadcrumb}</div>}
        </div>
      )}

      <div className="topbar-tools">
        {actions}
        <button
          type="button"
          className="icon-btn theme-btn"
          aria-label="테마 전환"
          onClick={toggleTheme}
        >
          <span className="sun">
            <IconSun />
          </span>
          <span className="moon">
            <IconMoon />
          </span>
        </button>
      </div>
    </header>
  );
}
