/*
 * 사이드바 내비 구성 (M6 — T6.15). screen-spec §5.0·§6.
 *
 * "관리" 그룹(superOnly)은 SUPER_ADMIN 만 노출 — Sidebar 가 useAuth().isSuperAdmin
 * 으로 필터한다. 백엔드 권한: posts·upload·me=EDITOR↑, users·categories·tags·
 * settings·home-layout·theme=SUPER_ADMIN.
 *
 * 2단계 워커가 새 관리자 화면을 추가할 때 여기에 항목을 등록한다(라우트 규약 핸드오프).
 */
import type { ReactNode } from "react";
import {
  IconHome,
  IconFileText,
  IconFile,
  IconLayout,
  IconFolder,
  IconTag,
  IconUsers,
  IconPalette,
  IconSettings,
  IconImage,
  IconLineChart,
} from "./icons";

export interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  /** /admin/posts 처럼 하위 경로까지 active 매칭할지(기본 정확 일치). */
  matchPrefix?: boolean;
}

export interface NavGroup {
  /** 그룹 라벨(없으면 라벨 행 생략). */
  label?: string;
  items: NavItem[];
  /** SUPER_ADMIN 전용 그룹. */
  superOnly?: boolean;
}

/** 사이드바 내비 트리. */
export const NAV_GROUPS: NavGroup[] = [
  {
    items: [
      { href: "/admin", label: "대시보드", icon: <IconHome /> },
      {
        href: "/admin/posts",
        label: "글 관리",
        icon: <IconFileText />,
        matchPrefix: true,
      },
    ],
  },
  {
    label: "관리",
    superOnly: true,
    items: [
      {
        href: "/admin/media-library",
        label: "미디어",
        icon: <IconImage />,
        matchPrefix: true,
      },
      { href: "/admin/home-layout", label: "홈 레이아웃", icon: <IconLayout /> },
      {
        href: "/admin/categories",
        label: "카테고리",
        icon: <IconFolder />,
        matchPrefix: true,
      },
      { href: "/admin/tags", label: "태그", icon: <IconTag />, matchPrefix: true },
      {
        href: "/admin/stats",
        label: "통계",
        icon: <IconLineChart />,
        matchPrefix: true,
      },
      { href: "/admin/users", label: "계정", icon: <IconUsers />, matchPrefix: true },
      {
        href: "/admin/pages",
        label: "페이지",
        icon: <IconFile />,
        matchPrefix: true,
      },
      {
        href: "/admin/footer",
        label: "푸터 메뉴",
        icon: <IconLayout />,
        matchPrefix: true,
      },
      { href: "/admin/theme", label: "테마", icon: <IconPalette /> },
      { href: "/admin/settings", label: "설정", icon: <IconSettings /> },
    ],
  },
];
