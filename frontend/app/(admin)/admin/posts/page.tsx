/*
 * 관리자 글 목록 (M6 — T6.19). screen-spec §5.3, 레퍼런스 admin/posts.html,
 * api-spec §5.1.4·X-19.
 *
 * 상태 탭(전체/발행/임시/예약) · 타입 · 카테고리 · 정렬 · 제목 검색 · 0-base 페이징.
 * 행 메뉴: 편집 / 미리보기(새 탭) / 복제 / 삭제. 일괄 삭제(선택 항목 순차 호출).
 *
 * 복제(X-19): getPost(id) → 필드 복사(slug 비움 → 백엔드 재생성, status=DRAFT,
 *   publishedAt 제거) → createPost.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminShell,
  Topbar,
  Table,
  Pagination,
  Segment,
  Select,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  useToast,
  IconSearch,
  IconPlus,
  IconFileText,
  IconTrash,
} from "@/components/admin";
import { postsApi } from "@/lib/admin";
import type {
  AdminPostListParams,
  AdminPostSort,
  AdminPostStatusFilter,
  AdminPostSummary,
  PostType,
  PostWriteRequest,
} from "@/lib/admin";
import { getCategories } from "@/lib/api";
import type { CategoryDto } from "@/lib/types";
import { PostRow } from "@/components/admin/posts-list/PostRow";

const PAGE_SIZE = 20;

const STATUS_OPTIONS: { value: AdminPostStatusFilter; label: string }[] = [
  { value: "ALL", label: "전체" },
  { value: "PUBLISHED", label: "발행" },
  { value: "DRAFT", label: "임시" },
  { value: "SCHEDULED", label: "예약" },
];

const TYPE_OPTIONS = [
  { value: "ALL", label: "타입: 전체" },
  { value: "ARTICLE", label: "기사" },
  { value: "REVIEW", label: "리뷰" },
];

const SORT_OPTIONS = [
  { value: "latest", label: "정렬: 최신순" },
  { value: "published", label: "발행날짜순" },
  { value: "views", label: "조회수순" },
  { value: "title", label: "제목순" },
];

export default function AdminPostsPage() {
  const { toast } = useToast();

  // ── 필터 상태 ──
  const [status, setStatus] = useState<AdminPostStatusFilter>("ALL");
  const [type, setType] = useState<"ALL" | PostType>("ALL");
  const [category, setCategory] = useState<string>("ALL");
  const [sort, setSort] = useState<AdminPostSort>("latest");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(0);

  // ── 데이터 ──
  const [rows, setRows] = useState<AdminPostSummary[] | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [categories, setCategories] = useState<CategoryDto[]>([]);

  // ── 선택 / 다이얼로그 ──
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmTarget, setConfirmTarget] = useState<
    AdminPostSummary | "bulk" | null
  >(null);
  const [busy, setBusy] = useState(false);

  // 제목 검색 디바운스(검색 시 첫 페이지로).
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  // 필터 변경 시 페이지 리셋(검색 제외 — 위에서 처리).
  useEffect(() => {
    setPage(0);
  }, [status, type, category, sort]);

  // 카테고리 목록(공개 API).
  useEffect(() => {
    let alive = true;
    void getCategories()
      .then((res) => {
        if (alive) setCategories(res.content);
      })
      .catch(() => {
        /* 카테고리 필터는 보조 — 실패 시 전체만 노출. */
      });
    return () => {
      alive = false;
    };
  }, []);

  const params = useMemo<AdminPostListParams>(
    () => ({
      status,
      type: type === "ALL" ? undefined : type,
      category: category === "ALL" ? undefined : category,
      q: debouncedQ || undefined,
      sort,
      page,
      size: PAGE_SIZE,
    }),
    [status, type, category, debouncedQ, sort, page],
  );

  // 동시성: 마지막 요청만 반영.
  const reqSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++reqSeq.current;
    setLoadError(false);
    try {
      const res = await postsApi.listPosts(params);
      if (seq !== reqSeq.current) return;
      setRows(res.content);
      setTotalPages(res.totalPages);
      setTotalElements(res.totalElements);
      setSelected(new Set());
    } catch {
      if (seq !== reqSeq.current) return;
      setRows([]);
      setLoadError(true);
    }
  }, [params]);

  useEffect(() => {
    void load();
  }, [load]);

  // ── 선택 토글 ──
  const toggleRow = useCallback((id: number) => {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allChecked = !!rows && rows.length > 0 && selected.size === rows.length;
  const toggleAll = useCallback(() => {
    setSelected((cur) => {
      if (!rows) return cur;
      if (cur.size === rows.length) return new Set();
      return new Set(rows.map((r) => r.id));
    });
  }, [rows]);

  // ── 복제(X-19) ──
  const duplicate = useCallback(
    async (post: AdminPostSummary) => {
      try {
        const detail = await postsApi.getPost(post.id);
        const body: PostWriteRequest = {
          type: detail.type,
          // slug 미지정 → 백엔드가 title 기반 재생성(충돌 시 -2 등).
          categoryId: detail.category.id,
          title: `${detail.title} (복사본)`,
          dek: detail.dek,
          body: detail.body,
          status: "DRAFT",
          layout: detail.layout,
          coverImage: detail.coverImage,
          coverImageAlt: detail.coverImageAlt,
          tagIds: detail.tags.map((t) => t.id),
          // publishedAt 제거(DRAFT).
          metaTitle: detail.metaTitle,
          metaDescription: detail.metaDescription,
          ogImage: detail.ogImage,
          canonicalUrl: detail.canonicalUrl,
          robotsIndex: detail.robotsIndex,
          review: detail.review ?? undefined,
        };
        await postsApi.createPost(body);
        toast("글을 복제했습니다");
        await load();
      } catch {
        toast("복제에 실패했습니다", "err");
      }
    },
    [load, toast],
  );

  // ── 삭제(단건/일괄) ──
  const performDelete = useCallback(async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      if (confirmTarget === "bulk") {
        const ids = [...selected];
        for (const id of ids) {
          await postsApi.deletePost(id);
        }
        toast(`${ids.length}개 글을 삭제했습니다`);
      } else {
        await postsApi.deletePost(confirmTarget.id);
        toast("글을 삭제했습니다");
      }
      setConfirmTarget(null);
      await load();
    } catch {
      toast("삭제에 실패했습니다", "err");
    } finally {
      setBusy(false);
    }
  }, [confirmTarget, selected, load, toast]);

  const summary = rows
    ? `총 ${totalElements.toLocaleString("ko-KR")}개의 글`
    : "불러오는 중…";

  return (
    <AdminShell>
      <Topbar
        title="글 목록"
        actions={
          <a className="btn primary" href="/admin/posts/new">
            <IconPlus />새 글 작성
          </a>
        }
      />
      <main className="page-body">
        <div className="page-h">
          <h1>글 목록</h1>
          <p>{summary}</p>
        </div>

        {/* 상태 탭 */}
        <div style={{ marginBottom: 14 }}>
          <Segment
            value={status}
            onChange={(v) => setStatus(v as AdminPostStatusFilter)}
            options={STATUS_OPTIONS}
          />
        </div>

        {/* 툴바: 검색 · 타입 · 카테고리 · 정렬 */}
        <div className="toolbar">
          <div className="search input-icon">
            <IconSearch />
            <input
              className="input"
              placeholder="제목 검색"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="제목 검색"
            />
          </div>
          <Select
            style={{ width: "auto" }}
            value={type}
            onChange={(e) => setType(e.target.value as "ALL" | PostType)}
            options={TYPE_OPTIONS}
            aria-label="타입 필터"
          />
          <Select
            style={{ width: "auto" }}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[
              { value: "ALL", label: "카테고리: 전체" },
              ...categories.map((c) => ({ value: c.slug, label: c.name })),
            ]}
            aria-label="카테고리 필터"
          />
          <Select
            style={{ width: "auto" }}
            value={sort}
            onChange={(e) => setSort(e.target.value as AdminPostSort)}
            options={SORT_OPTIONS}
            aria-label="정렬"
          />
        </div>

        {/* 일괄 작업 바 */}
        {selected.size > 0 && (
          <div
            className="flex items-center gap-12"
            style={{
              marginBottom: 14,
              padding: "10px 14px",
              borderRadius: 10,
              background: "var(--surface-2)",
            }}
          >
            <span style={{ fontWeight: 600, fontSize: 13.5 }}>
              {selected.size}개 선택됨
            </span>
            <button
              type="button"
              className="btn danger-solid"
              style={{ marginLeft: "auto" }}
              onClick={() => setConfirmTarget("bulk")}
            >
              <IconTrash />
              선택 삭제
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setSelected(new Set())}
            >
              선택 해제
            </button>
          </div>
        )}

        {/* 테이블 */}
        <div className="card">
          {rows === null ? (
            <div className="card-pad">
              <Skeleton height={20} style={{ marginBottom: 14 }} />
              <Skeleton height={20} style={{ marginBottom: 14 }} />
              <Skeleton height={20} style={{ marginBottom: 14 }} />
              <Skeleton height={20} />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<IconFileText />}
              title={
                loadError
                  ? "목록을 불러오지 못했습니다"
                  : debouncedQ || status !== "ALL" || type !== "ALL" || category !== "ALL"
                    ? "조건에 맞는 글이 없습니다"
                    : "아직 작성된 글이 없습니다"
              }
              description={
                loadError
                  ? "잠시 후 다시 시도해주세요."
                  : debouncedQ || status !== "ALL" || type !== "ALL" || category !== "ALL"
                    ? "필터를 조정해보세요."
                    : "첫 글을 작성해보세요."
              }
              action={
                loadError ? (
                  <button type="button" className="btn" onClick={() => void load()}>
                    다시 시도
                  </button>
                ) : (
                  <a className="btn primary" href="/admin/posts/new">
                    <IconPlus />새 글 작성
                  </a>
                )
              }
            />
          ) : (
            <Table
              columns={[
                {
                  key: "check",
                  tight: true,
                  label: (
                    <span
                      className={`cbx${allChecked ? " on" : ""}`}
                      role="checkbox"
                      aria-checked={allChecked}
                      tabIndex={0}
                      aria-label="전체 선택"
                      onClick={toggleAll}
                      onKeyDown={(e) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          toggleAll();
                        }
                      }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  ),
                },
                { key: "thumb", tight: true, label: "" },
                { key: "title", label: "제목" },
                { key: "type", label: "타입" },
                { key: "category", label: "카테고리" },
                { key: "status", label: "상태" },
                { key: "views", label: "조회수", numeric: true },
                { key: "date", label: "발행일" },
                { key: "updated", label: "최종 수정일" },
                { key: "menu", label: "" },
              ]}
            >
              {rows.map((post) => (
                <PostRow
                  key={post.id}
                  post={post}
                  checked={selected.has(post.id)}
                  onToggle={toggleRow}
                  onDuplicate={duplicate}
                  onDelete={(p) => setConfirmTarget(p)}
                />
              ))}
            </Table>
          )}
        </div>

        {totalPages > 1 && (
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        )}
      </main>

      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => !busy && setConfirmTarget(null)}
        onConfirm={() => void performDelete()}
        title={confirmTarget === "bulk" ? "선택한 글을 삭제할까요?" : "글을 삭제할까요?"}
        message="이 작업은 되돌릴 수 없습니다. 발행된 글이라면 공개 사이트에서도 즉시 사라집니다."
        confirmLabel="삭제"
        danger
        pending={busy}
      />
    </AdminShell>
  );
}
