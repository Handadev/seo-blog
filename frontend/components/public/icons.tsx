/*
 * 공개 영역 공유 SVG 아이콘 (레퍼런스 마크업의 인라인 svg 이식).
 * 순수 프레젠테이션 — 서버 컴포넌트. aria-hidden 기본(라벨은 부모 버튼/링크가 제공).
 */
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = (props: IconProps) => ({
  viewBox: "0 0 24 24",
  fill: "none" as const,
  stroke: "currentColor",
  strokeWidth: 2,
  "aria-hidden": true,
  ...props,
});

export function MenuIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 6h18M3 12h18M3 18h18" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <svg {...base(props)} className={`sun ${props.className ?? ""}`.trim()}>
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" />
    </svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <svg {...base(props)} className={`moon ${props.className ?? ""}`.trim()}>
      <path d="M21 12.5A8.5 8.5 0 1 1 11.5 3a6.5 6.5 0 0 0 9.5 9.5z" />
    </svg>
  );
}

/** placeholder(.ph) 안에 들어가는 기본 사진 아이콘. */
export function PhotoIcon(props: IconProps) {
  return (
    <svg {...base({ strokeWidth: 1.5, ...props })}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.8" />
      <path d="M21 16l-5-5L5 19" />
    </svg>
  );
}

/* ---- 푸터 소셜 ---- */
export function XIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M18.9 2H22l-7.2 8.3L23.3 22h-6.6l-5.2-6.8L5.6 22H2.4l7.7-8.8L1 2h6.8l4.7 6.2L18.9 2zm-1.2 18h1.8L7.4 3.8H5.5L17.7 20z" />
    </svg>
  );
}

export function YouTubeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M23 12s0-3.2-.4-4.7a2.5 2.5 0 0 0-1.7-1.8C19.3 5 12 5 12 5s-7.3 0-8.9.5A2.5 2.5 0 0 0 1.4 7.3C1 8.8 1 12 1 12s0 3.2.4 4.7a2.5 2.5 0 0 0 1.7 1.8C4.7 19 12 19 12 19s7.3 0 8.9-.5a2.5 2.5 0 0 0 1.7-1.8C23 15.2 23 12 23 12zM9.8 15.3V8.7l5.7 3.3-5.7 3.3z" />
    </svg>
  );
}

export function InstagramIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function FacebookIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.7l-.4 2.9h-2.3v7A10 10 0 0 0 22 12z" />
    </svg>
  );
}

export function ThreadsIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M16.705 11.12a6.6 6.6 0 0 0-.249-.114c-.146-2.694-1.616-4.236-4.084-4.252h-.033c-1.476 0-2.704.63-3.46 1.778l1.357.93c.564-.856 1.45-1.038 2.103-1.038h.022c.814.005 1.428.242 1.825.703.29.337.483.802.578 1.39a10.4 10.4 0 0 0-2.343-.113c-2.356.135-3.871 1.51-3.77 3.42.052.97.535 1.804 1.36 2.35.699.461 1.598.687 2.534.636 1.236-.068 2.206-.539 2.882-1.4.514-.654.838-1.501.981-2.57.589.356 1.025.824 1.266 1.387.41.957.434 2.529-.851 3.813-1.127 1.126-2.482 1.613-4.529 1.628-2.27-.017-3.987-.745-5.103-2.164-1.045-1.329-1.585-3.249-1.605-5.706.02-2.458.56-4.378 1.605-5.707C8.679 4.348 10.396 3.62 12.666 3.603c2.286.017 4.033.748 5.193 2.174.569.7.998 1.58 1.28 2.605l1.59-.424c-.342-1.262-.88-2.35-1.612-3.252C17.633 2.864 15.46 1.926 12.672 1.91h-.011c-2.783.016-4.93.957-6.385 2.797C4.981 6.342 4.328 8.605 4.306 11.987v.026c.022 3.382.675 5.645 1.97 7.28 1.455 1.84 3.602 2.781 6.385 2.797h.011c2.474-.014 4.217-.661 5.653-2.096 1.879-1.876 1.822-4.228 1.203-5.674-.444-1.037-1.291-1.879-2.451-2.435Zm-4.247 4.31c-1.035.058-2.11-.407-2.163-1.412-.04-.745.53-1.575 2.227-1.673q.292-.017.572-.017c.616 0 1.192.06 1.716.174-.196 2.443-1.344 2.87-2.352 2.928Z" />
    </svg>
  );
}

export function TikTokIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M16.6 5.8a4.3 4.3 0 0 1-1-2.8h-3v12.2a2.4 2.4 0 0 1-2.4 2.3 2.4 2.4 0 0 1-1.1-4.5 2.4 2.4 0 0 1 1.7-.2V9.7a5.4 5.4 0 0 0-4.6 9.3 5.4 5.4 0 0 0 9.3-3.8V9.1a7.2 7.2 0 0 0 4.2 1.3V7.4a4.3 4.3 0 0 1-3.1-1.6z" />
    </svg>
  );
}

export function NaverBlogIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845Z" />
    </svg>
  );
}

export function KakaoChannelIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M12 3.5C6.8 3.5 2.5 6.9 2.5 11c0 2.7 1.8 5 4.5 6.3-.2.7-.7 2.5-.8 2.9 0 .2.1.4.4.2.2-.1 2.7-1.8 3.7-2.5.5.1 1.1.1 1.7.1 5.2 0 9.5-3.4 9.5-7.5S17.2 3.5 12 3.5z" />
    </svg>
  );
}

/** icon 키 → 컴포넌트 (푸터 socialLinks 채널 키 매핑, M25). */
export const SOCIAL_ICONS = {
  x: XIcon,
  youtube: YouTubeIcon,
  instagram: InstagramIcon,
  facebook: FacebookIcon,
  threads: ThreadsIcon,
  tiktok: TikTokIcon,
  naverBlog: NaverBlogIcon,
  kakaoChannel: KakaoChannelIcon,
} as const;
