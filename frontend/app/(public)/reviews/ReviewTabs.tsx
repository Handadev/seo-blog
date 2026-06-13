"use client";
/*
 * 리뷰 카테고리 필터 탭 ([전체]+카테고리, X-32) — active 표시용 클라이언트 컴포넌트.
 *
 * 쉘을 정적 프리렌더로 유지하기 위해 active(?category=)·sort 유지 판정만 클라이언트에서
 * useSearchParams 로 처리한다(정적 렌더 시 Suspense 경계 필요 → page 에서 감쌈).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";

export interface ReviewTab {
  slug: string;
  name: string;
}

export function ReviewTabs({ tabs }: { tabs: ReviewTab[] }) {
  const sp = useSearchParams();
  const activeCategory = sp.get("category") ?? "";
  const sort = sp.get("sort") === "rating" ? "rating" : "latest";

  const tabHref = (slug: string) => {
    const qs = new URLSearchParams();
    if (slug) qs.set("category", slug);
    if (sort === "rating") qs.set("sort", "rating");
    const s = qs.toString();
    return s ? `/reviews?${s}` : "/reviews";
  };

  return (
    <nav className="cat-tabs">
      {tabs.map((tab) => (
        <Link
          key={tab.slug || "all"}
          href={tabHref(tab.slug)}
          className={activeCategory === tab.slug ? "active" : undefined}
        >
          {tab.name}
        </Link>
      ))}
    </nav>
  );
}
