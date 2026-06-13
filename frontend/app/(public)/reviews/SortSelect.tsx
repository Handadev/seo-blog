/*
 * 리뷰 정렬 셀렉트 (T3.10 — 최신순/평점순).
 *
 * 변경 시 ?sort= 쿼리를 갱신하며 라우팅한다(category 필터는 유지).
 * 쿼리 뷰는 동적 렌더이므로 클라이언트 내비게이션으로 처리한다.
 */
"use client";

import { useRouter } from "next/navigation";

export function SortSelect({
  sort,
  category,
}: {
  sort: "latest" | "rating";
  category?: string;
}) {
  const router = useRouter();

  function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value;
    const qs = new URLSearchParams();
    if (category) qs.set("category", category);
    if (next === "rating") qs.set("sort", "rating");
    const s = qs.toString();
    router.push(s ? `/reviews?${s}` : "/reviews");
  }

  return (
    <select
      className="sort-select"
      value={sort}
      onChange={onChange}
      aria-label="정렬"
    >
      <option value="latest">최신순</option>
      <option value="rating">평점순</option>
    </select>
  );
}
