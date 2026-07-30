/*
 * 사이트 헤더 (screen-spec §3.1, 레퍼런스 index.html site-header).
 *
 * 서버 컴포넌트 — GET /api/categories 로 내비를 동적 구성한다.
 *  - 카테고리 탭 = [홈] + 카테고리(sortOrder) + [리뷰(/reviews, X-32 — branding 설정으로 노출/이름, M22)]
 *    → 전기차/모빌리티 칩은 미노출(X-23). cat-bar 도 동일(레퍼런스의 전기차/모빌리티 제거).
 *  - M27: 정보 링크(사이트 소개·문의하기)를 데스크톱 main-nav + 모바일 햄버거 메뉴에 추가한다.
 *    콘텐츠 탐색 전용인 모바일 cat-bar 는 카테고리 탭만 유지(가로 스크롤 공간 보호).
 *  - 인터랙션(검색 펼침·테마 토글·모바일 메뉴)만 client 컴포넌트로 분리.
 * 카테고리 fetch 실패 시 빈 목록으로 폴백(헤더는 항상 렌더 — 읽기 가용성).
 */
import { getCategories } from "@/lib/api";
import { HEADER_INFO_LINKS } from "@/lib/site-constants";
import type { CategoryDto, PublicBranding } from "@/lib/types";
import { Brand } from "./Brand";
import { NavLinks } from "./NavLinks";
import { MobileNav, type NavItem } from "./MobileNav";
import { HeaderSearch } from "./HeaderSearch";
import { ThemeToggle } from "./ThemeToggle";

function buildNavItems(
  categories: CategoryDto[],
  branding?: PublicBranding | null,
): NavItem[] {
  const cats = categories.map<NavItem>((c) => ({
    label: c.name,
    href: `/category/${c.slug}`,
  }));
  const items: NavItem[] = [{ label: "홈", href: "/" }, ...cats];
  // '리뷰' 항목(카테고리 아님, X-32) — branding 설정으로 노출 on/off·이름 변경(M22).
  // branding 미설정(공개 fetch 실패 등) 시 기본 노출·"리뷰".
  const reviewEnabled = branding?.reviewNavEnabled ?? true;
  if (reviewEnabled) {
    items.push({ label: branding?.reviewNavLabel || "리뷰", href: "/reviews" });
  }
  return items;
}

export async function SiteHeader({
  branding,
}: {
  branding?: PublicBranding | null;
}) {
  let categories: CategoryDto[] = [];
  try {
    const res = await getCategories();
    categories = res.content;
  } catch {
    // 카테고리 API 실패 — 홈+리뷰만으로 폴백.
  }
  const catItems = buildNavItems(categories, branding);
  // 정보 링크(M27) — 카테고리 탭 뒤에 붙여 소개·문의를 1클릭 거리로 노출.
  const infoItems: NavItem[] = HEADER_INFO_LINKS.map((l) => ({
    ...l,
    kind: "info" as const,
  }));
  const fullItems = [...catItems, ...infoItems];

  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <MobileNav items={fullItems} />
        <Brand branding={branding} />
        <NavLinks items={fullItems} variant="main-nav" />
        <div className="header-tools">
          <HeaderSearch />
          <ThemeToggle />
        </div>
      </div>
      {/* 모바일 카테고리 바(데스크톱에선 globals.css 가 숨김) — 정보 링크 제외, 카테고리 탐색 전용. */}
      <NavLinks items={catItems} variant="cat-bar" />
    </header>
  );
}
