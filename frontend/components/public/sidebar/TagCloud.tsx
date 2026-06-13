/*
 * 인기 태그 클라우드 (.tag-cloud — 레퍼런스 "인기 태그").
 *
 * TagWithCountDto[] 를 "#name" 링크로 렌더한다 → /tag/{slug}.
 * 데이터: GET /api/tags?sort=popular (getTags → ContentResponse<TagWithCountDto>).
 */
import Link from "next/link";
import type { TagWithCountDto } from "@/lib/types";

export function TagCloud({ tags }: { tags: TagWithCountDto[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="tag-cloud">
      {tags.map((tag) => (
        <Link key={tag.id} href={`/tag/${tag.slug}`}>
          #{tag.name}
        </Link>
      ))}
    </div>
  );
}
