/*
 * 관리자 공통 컴포넌트 배럴 (M6 — T6.15).
 *
 * 2단계 워커(로그인·대시보드/글목록·에디터)는 여기서 공통 UI 를 가져온다.
 *   import { AdminShell, Topbar, Table, Modal, useToast } from "@/components/admin";
 *
 * 인증 훅은 lib 에 있으므로 함께 재수출한다(단일 import 경로).
 */

// 셸·레이아웃
export { AdminShell } from "./AdminShell";
export { AdminProviders } from "./AdminProviders";
export { Sidebar } from "./Sidebar";
export { Topbar, type TopbarProps } from "./Topbar";
export { Brand } from "./Brand";
export { AdminThemeScript } from "./AdminThemeScript";
export { NAV_GROUPS, type NavItem, type NavGroup } from "./nav-config";

// 컨텍스트·훅
export { AdminUIProvider, useAdminUI, type AdminTheme } from "./admin-ui-context";
export { ToastProvider, useToast, type ToastType } from "./Toast";

// 공통 UI
export { Table, type TableColumn, type TableProps } from "./Table";
export { Modal, type ModalProps } from "./Modal";
export {
  ConfirmDialog,
  type ConfirmDialogProps,
} from "./ConfirmDialog";
export { Segment, type SegmentOption, type SegmentProps } from "./Segment";
export { Select, type SelectOption, type SelectProps } from "./Select";
export { RowMenu, type RowMenuItem, type RowMenuProps } from "./RowMenu";
export { Badge, StatusBadge, TypeBadge, RoleBadge } from "./Badge";
export { Pagination, type PaginationProps } from "./Pagination";
export { EmptyState, type EmptyStateProps } from "./EmptyState";
export { Skeleton, type SkeletonProps } from "./Skeleton";

// 아이콘 세트
export * from "./icons";

// 인증 훅(lib) 재수출 — 컴포넌트와 같은 경로에서 가져올 수 있게.
export { useAuth, AuthProvider, type AuthStatus } from "@/lib/admin/auth-context";
