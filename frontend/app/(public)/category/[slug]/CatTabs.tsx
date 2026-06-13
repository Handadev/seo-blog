"use client";
/*
 * 카테고리 서브탭 ([전체]+category.subTags, X-23) — active 표시용 클라이언트 컴포넌트.
 *
 * 쉘을 정적 프리렌더로 유지하기 위해 active(?tag=) 판정만 클라이언트에서 useSearchParams 로
 * 처리한다. 정적 렌더 시 useSearchParams 는 Suspense 경계가 필요하므로 page 에서 감싼다
 * (NavLinks 의 usePathname 패턴과 동일한 active-highlight 역할).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";

export function CatTabs({ slug, subTags }: { slug: string; subTags: string[] }) {
  const activeTag = useSearchParams().get("tag") ?? "";
  const tabs = ["", ...subTags];
  const tabHref = (tag: string) =>
    tag ? `/category/${slug}?tag=${tag}` : `/category/${slug}`;

  return (
    <nav className="cat-tabs">
      {tabs.map((tag) => (
        <Link
          key={tag || "all"}
          href={tabHref(tag)}
          className={activeTag === tag ? "active" : undefined}
        >
          {tag ? `#${tag}` : "전체"}
        </Link>
      ))}
    </nav>
  );
}
