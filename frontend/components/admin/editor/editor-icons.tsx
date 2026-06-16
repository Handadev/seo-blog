/*
 * 에디터 전용 아이콘 (M6 — T6.20). 공통 components/admin/icons 에 없는 툴바·폼 아이콘만.
 * 공통 Svg 래퍼와 동일 규약(viewBox 0 0 24 24, currentColor stroke).
 */
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconLink = (p: IconProps) => (
  <Svg {...p}><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></Svg>
);
export const IconImage = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" /></Svg>
);
export const IconQuote = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d="M7 7H4v6h3l-2 4h2l2-4V7zm9 0h-3v6h3l-2 4h2l2-4V7z" /></svg>
);
export const IconList = (p: IconProps) => (
  <Svg {...p}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></Svg>
);
export const IconCta = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="8" width="18" height="8" rx="3" /></Svg>
);
export const IconEmbed = (p: IconProps) => (
  <Svg {...p}><path d="M8 5v14l11-7z" /></Svg>
);
export const IconCallout = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v4h1" /></Svg>
);
export const IconStar = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z" /></svg>
);
export const IconStarOutline = (p: IconProps) => (
  <Svg strokeWidth={1.6} {...p}><path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z" /></Svg>
);
export const IconMinus = (p: IconProps) => (
  <Svg {...p}><path d="M5 12h14" /></Svg>
);
export const IconUpload = (p: IconProps) => (
  <Svg {...p}><path d="M12 5v10M7 10l5-5 5 5M5 19h14" /></Svg>
);
// ── M12 텍스트 서식 8종 ─────────────────────────────────────────
export const IconStrike = (p: IconProps) => (
  <Svg {...p}><path d="M4 12h16M7 7a4 3 0 0 1 4-2h3a3 3 0 0 1 1 5M9 14a3 3 0 0 0 1 4h3a4 3 0 0 0 4-2" /></Svg>
);
export const IconUnderline = (p: IconProps) => (
  <Svg {...p}><path d="M7 4v6a5 5 0 0 0 10 0V4M5 20h14" /></Svg>
);
export const IconHighlight = (p: IconProps) => (
  <Svg {...p}><path d="M4 20h16" /><path d="M9 16l-3 1 1-3 8-8 2 2-8 8z" /><path d="M13 6l2 2" /></Svg>
);
export const IconOrderedList = (p: IconProps) => (
  <Svg {...p}><path d="M10 6h11M10 12h11M10 18h11M4 5h1v4M4 9h2M4 14h2a1 1 0 0 1 0 2l-2 2h2" /></Svg>
);
export const IconAlignLeft = (p: IconProps) => (
  <Svg {...p}><path d="M4 6h16M4 12h10M4 18h13" /></Svg>
);
export const IconAlignCenter = (p: IconProps) => (
  <Svg {...p}><path d="M4 6h16M7 12h10M5 18h14" /></Svg>
);
export const IconAlignRight = (p: IconProps) => (
  <Svg {...p}><path d="M4 6h16M10 12h10M7 18h13" /></Svg>
);
export const IconAlignJustify = (p: IconProps) => (
  <Svg {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Svg>
);
export const IconTable = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 10h18M3 15h18M9 4v16M15 4v16" /></Svg>
);
export const IconChecklist = (p: IconProps) => (
  <Svg {...p}><path d="M11 6h10M11 12h10M11 18h10" /><path d="M3 6l1.5 1.5L7 5M3 17l1.5 1.5L7 16" /></Svg>
);
// 표 행/열 조작용 ± 미니 아이콘.
export const IconRowAdd = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="6" rx="1" /><path d="M12 14v6M9 17h6" /></Svg>
);
export const IconRowDel = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="6" rx="1" /><path d="M9 17h6" /></Svg>
);
export const IconColAdd = (p: IconProps) => (
  <Svg {...p}><rect x="4" y="3" width="6" height="18" rx="1" /><path d="M17 9v6M14 12h6" /></Svg>
);
export const IconColDel = (p: IconProps) => (
  <Svg {...p}><rect x="4" y="3" width="6" height="18" rx="1" /><path d="M14 12h6" /></Svg>
);
export const IconTrash = (p: IconProps) => (
  <Svg {...p}><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></Svg>
);
// M19.5 — 표 헤더 행/열 토글. 강조 영역(최상단 행 / 최좌측 열)을 채워 표시.
export const IconHeaderRow = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 9h18M9 9v11M15 9v11" /><path d="M4 4.5h16v4H4z" fill="currentColor" stroke="none" opacity="0.35" /></Svg>
);
export const IconHeaderCol = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M9 4v16M3 9h18M3 15h18" /><path d="M3.5 5h5v14h-5z" fill="currentColor" stroke="none" opacity="0.35" /></Svg>
);

// ── M13 미디어 라이브러리 ───────────────────────────────────────
export const IconSearch = (p: IconProps) => (
  <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></Svg>
);
export const IconCheck = (p: IconProps) => (
  <Svg strokeWidth={3} {...p}><path d="M5 13l4 4L19 7" /></Svg>
);
export const IconWarning = (p: IconProps) => (
  <Svg {...p}><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></Svg>
);
// 라이브러리 토글 버튼(reference tt-library).
export const IconLibrary = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="7" width="13" height="13" rx="2" /><path d="M8 7V4.5A1.5 1.5 0 0 1 9.5 3H20a1 1 0 0 1 1 1v10.5A1.5 1.5 0 0 1 19.5 16H17" /></Svg>
);

// 북마크(즐겨찾기) — filled 면 채움(currentColor), 아니면 빈 외곽선(M17).
export const IconBookmark = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Svg fill={filled ? "currentColor" : "none"} {...p}>
    <path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1z" />
  </Svg>
);

// "내 글" 버튼 — 문서 + 링크(reference btn-insert-post).
export const IconPostLink = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 3h9l5 5v13H5z" />
    <path d="M14 3v5h5" />
    <path d="M9.5 14.5a2 2 0 0 0 2.8 0l1-1a2 2 0 0 0-2.8-2.8M11.5 13.5a2 2 0 0 0-2.8 0l-1 1a2 2 0 0 0 2.8 2.8" />
  </Svg>
);
