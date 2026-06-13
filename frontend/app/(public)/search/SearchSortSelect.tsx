/*
 * 검색 정렬 셀렉트 (T5.4 — 관련도순/최신순/인기순, screen-spec §4.5 결과 바).
 *
 * 변경 시 ?sort= 를 갱신하며 라우팅한다(q·tag 는 유지, page 는 0 으로 리셋).
 * /search 는 force-dynamic 이라 클라이언트 내비게이션으로 동적 재요청한다.
 */
"use client";

import { useRouter } from "next/navigation";
import type { SearchSort } from "@/lib/types";

export function SearchSortSelect({
  sort,
  q,
  tag,
}: {
  sort: SearchSort;
  q?: string;
  tag?: string;
}) {
  const router = useRouter();

  function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value;
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (tag) qs.set("tag", tag);
    if (next !== "relevance") qs.set("sort", next);
    const s = qs.toString();
    router.push(s ? `/search?${s}` : "/search");
  }

  return (
    <select
      className="sort-select"
      value={sort}
      onChange={onChange}
      aria-label="정렬"
    >
      <option value="relevance">관련도순</option>
      <option value="latest">최신순</option>
      <option value="popular">인기순</option>
    </select>
  );
}
