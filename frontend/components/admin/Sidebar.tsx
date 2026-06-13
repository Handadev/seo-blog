/*
 * 관리자 사이드바 (M6 — T6.15). screen-spec §5.0.
 *
 * 브랜드 + 새 글 버튼 + 그룹 내비("관리" 그룹은 SUPER_ADMIN 만) + 하단 계정 메뉴
 * (아바타·표시명·역할 배지 + 드롭다운: 프로필 설정/계정 관리/로그아웃).
 * active 링크는 현재 경로로 판정(matchPrefix 면 하위 경로 포함).
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/admin/auth-context";
import { NAV_GROUPS, type NavItem } from "./nav-config";
import { Brand } from "./Brand";
import { RoleBadge } from "./Badge";
import { Modal } from "./Modal";
import {
  IconPlus,
  IconChevronDown,
  IconUser,
  IconSettings,
  IconLogout,
} from "./icons";

function isActive(pathname: string, item: NavItem): boolean {
  if (item.matchPrefix) {
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }
  return pathname === item.href;
}

/** 아바타 이니셜 — 표시명 첫 글자. */
function initial(name: string): string {
  return name?.trim().slice(0, 1).toUpperCase() || "?";
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, isSuperAdmin, signOut } = useAuth();
  const [accountOpen, setAccountOpen] = useState(false);

  return (
    <aside className="sidebar">
      <Brand />

      <nav className="sb-nav">
        <Link href="/admin/posts/new" className="sb-newpost">
          <IconPlus />
          <span>새 글</span>
        </Link>

        {NAV_GROUPS.map((group, gi) => {
          if (group.superOnly && !isSuperAdmin) return null;
          return (
            <div key={gi}>
              {group.label && (
                <div className="sb-group-label">{group.label}</div>
              )}
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`sb-link${isActive(pathname, item) ? " active" : ""}`}
                  aria-current={isActive(pathname, item) ? "page" : undefined}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          );
        })}
      </nav>

      <div className="sb-foot">
        <button
          type="button"
          className="sb-account"
          onClick={() => setAccountOpen(true)}
          aria-haspopup="dialog"
        >
          <span className="avatar">{initial(user?.displayName ?? "")}</span>
          <span className="who">
            <span className="nm">{user?.displayName ?? "—"}</span>
            <span className="rl">
              {user && <RoleBadge role={user.role} />}
            </span>
          </span>
          <span className="chev">
            <IconChevronDown />
          </span>
        </button>
      </div>

      {/* 계정 메뉴 — 모달로 표현(접힌 사이드바·모바일에서도 일관). */}
      <Modal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title={user?.displayName ?? "계정"}
      >
        <div className="flex-col gap-8">
          <Link
            href="/admin/me"
            className="menu-item"
            onClick={() => setAccountOpen(false)}
          >
            <IconUser />
            프로필 설정
          </Link>
          {isSuperAdmin && (
            <Link
              href="/admin/settings"
              className="menu-item"
              onClick={() => setAccountOpen(false)}
            >
              <IconSettings />
              계정 관리
            </Link>
          )}
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item danger"
            onClick={() => {
              setAccountOpen(false);
              void signOut();
            }}
          >
            <IconLogout />
            로그아웃
          </button>
        </div>
      </Modal>
    </aside>
  );
}
