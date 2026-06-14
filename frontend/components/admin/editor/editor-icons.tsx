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
// "내 글" 버튼 — 문서 + 링크(reference btn-insert-post).
export const IconPostLink = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 3h9l5 5v13H5z" />
    <path d="M14 3v5h5" />
    <path d="M9.5 14.5a2 2 0 0 0 2.8 0l1-1a2 2 0 0 0-2.8-2.8M11.5 13.5a2 2 0 0 0-2.8 0l-1 1a2 2 0 0 0 2.8 2.8" />
  </Svg>
);
