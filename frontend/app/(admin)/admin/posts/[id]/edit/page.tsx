/*
 * 글 편집 — /admin/posts/[id]/edit (M6 — T6.20, screen-spec §5.4).
 *
 * 클라이언트 컴포넌트 — useParams 로 id 를 읽어 getPost(id) 로 상세를 로드(미발행 포함, X-14).
 * 로드 완료 후 PostEditor 에 initial 로 주입. 404(POST_NOT_FOUND) 면 안내 후 목록 링크.
 * 카테고리는 useCategories 로 same-origin 로드.
 */
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PostEditor, useCategories } from "@/components/admin/editor";
import { postsApi, AdminApiError } from "@/lib/admin";
import type { AdminPostDetail } from "@/lib/admin";

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; detail: AdminPostDetail }
  | { kind: "error"; message: string };

export default function EditPostPage() {
  const params = useParams<{ id: string }>();
  const categories = useCategories();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let alive = true;
    const id = Number(params.id);
    // NaN 가드도 비동기(reject)로 흘려 effect 동기 setState 를 피한다.
    const load = Number.isNaN(id)
      ? Promise.reject(new Error("BAD_ID"))
      : postsApi.getPost(id);
    load
      .then((detail) => {
        if (alive) setState({ kind: "ready", detail });
      })
      .catch((err) => {
        if (!alive) return;
        const message =
          err instanceof Error && err.message === "BAD_ID"
            ? "잘못된 글 주소입니다."
            : err instanceof AdminApiError && err.code === "POST_NOT_FOUND"
              ? "글을 찾을 수 없습니다."
              : err instanceof AdminApiError
                ? err.message
                : "글을 불러오지 못했습니다.";
        setState({ kind: "error", message });
      });
    return () => {
      alive = false;
    };
  }, [params.id]);

  if (state.kind === "loading") {
    return (
      <main className="page-body" style={{ padding: 40 }}>
        <div className="skel" style={{ height: 44, marginBottom: 16 }} />
        <div className="skel" style={{ height: 380 }} />
      </main>
    );
  }

  if (state.kind === "error") {
    return (
      <main className="page-body" style={{ padding: 60 }}>
        <div className="empty">
          <h3>{state.message}</h3>
          <p>요청한 글이 삭제되었거나 접근 권한이 없을 수 있습니다.</p>
          <a className="btn primary" href="/admin/posts">글 목록으로</a>
        </div>
      </main>
    );
  }

  return <PostEditor initial={state.detail} categories={categories} />;
}
