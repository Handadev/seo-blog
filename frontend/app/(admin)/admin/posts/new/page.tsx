/*
 * 새 글 작성 — /admin/posts/new (M6 — T6.20, screen-spec §5.4).
 *
 * 클라이언트 컴포넌트 — PostEditor 가 TipTap·자동저장 등 브라우저 상태를 다룬다.
 * 카테고리는 공개 엔드포인트를 same-origin 으로 로드(useCategories). initial 없음 = 신규.
 */
"use client";

import { PostEditor, useCategories } from "@/components/admin/editor";

export default function NewPostPage() {
  const categories = useCategories();
  return <PostEditor categories={categories} />;
}
