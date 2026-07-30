"use client";
/*
 * 메인 내비/카테고리 바 링크 (active 표시용 — usePathname).
 *
 * 서버(SiteHeader)에서 카테고리 API 로 구성한 항목을 받아 현재 경로에 active 클래스를 붙인다.
 * 홈("/")은 정확 일치, 그 외는 prefix 일치(카테고리 하위 글에서도 탭 유지).
 * variant 로 데스크톱 main-nav / 모바일 cat-bar 두 자리 모두 재사용.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "./MobileNav";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

interface NavLinksProps {
  items: NavItem[];
  variant: "main-nav" | "cat-bar";
}

export function NavLinks({ items, variant }: NavLinksProps) {
  const pathname = usePathname();
  return (
    <nav className={variant}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={
            [
              isActive(pathname, item.href) ? "active" : "",
              // 정보 페이지(소개·문의, M27)는 카테고리 탭보다 약하게 — CSS 가 폰트/색을 낮춘다.
              item.kind === "info" ? "nav-info" : "",
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
