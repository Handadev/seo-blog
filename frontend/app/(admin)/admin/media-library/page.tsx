/*
 * 미디어 라이브러리 독립 관리 페이지 (M24.3·M24.4 — media-library.html).
 *
 * 사이드바 "관리 › 미디어"에서 진입. 모든 글의 업로드 이미지를 한 곳에서 검색·포맷 필터·정렬·
 * 상세관리(alt 편집·URL 복사·다운로드·삭제·북마크). 에디터 안 모달(M13)과 별개의 독립 화면.
 *
 * 데이터: listMedia(page·size·q·sort·format) 직접 페이징 + getMediaStats(통계 2지표). 에디터
 * 컨텍스트가 없어 useMediaLibrary(본문 figure 스캔·insert/locate 의존)는 쓰지 않고, 목록 상태를
 * 페이지가 직접 관리한다. 업로드는 에디터의 MediaUploadModal 재사용 → uploadImage.
 *
 * 스코프 제외(결정 로그 2026-06-25): 사용 중/미사용 통계 카드·사용여부 필터·셀 배지·드로어
 * '사용 중인 글' 섹션은 넣지 않는다(참조 스캔 성능 핫스팟 회피).
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminShell,
  Topbar,
  Select,
  EmptyState,
  Skeleton,
  useToast,
  IconImage,
  IconSearch,
  IconUpload,
  IconBookmark,
} from "@/components/admin";
import { mediaApi, uploadApi, AdminApiError } from "@/lib/admin";
import type {
  MediaItem,
  MediaSort,
  MediaFormatFilter,
  MediaStats,
} from "@/lib/admin";
import { MediaUploadModal } from "@/components/admin/editor/MediaLibrary";
import type { MediaUploadInput } from "@/components/admin/editor/use-media-library";
import { MediaDrawer } from "@/components/admin/media-library/MediaDrawer";

const PAGE_SIZE = 24;
const SEARCH_DEBOUNCE_MS = 250;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

const SORT_OPTIONS = [
  { value: "new", label: "정렬: 최신순" },
  { value: "old", label: "오래된순" },
  { value: "name", label: "이름순" },
  { value: "size", label: "용량순" },
];
const FORMAT_OPTIONS = [
  { value: "all", label: "포맷: 전체" },
  { value: "webp", label: "WebP" },
  { value: "avif", label: "AVIF" },
  { value: "original", label: "원본" },
];

function fmtLabel(m: MediaItem): string {
  return m.format === "original" ? "원본" : m.format ? m.format.toUpperCase() : "";
}
function metaLine(m: MediaItem): string {
  const mb = m.sizeBytes / (1024 * 1024);
  const size = mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(m.sizeBytes / 1024))} KB`;
  const dim = m.width && m.height ? `${m.width}×${m.height}` : null;
  return [dim, size].filter(Boolean).join(" · ");
}
function totalBytesMB(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export default function MediaLibraryPage() {
  const { toast } = useToast();

  // 목록 상태(페이지 직접 관리 — q·sort·format 서버 파라미터).
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<MediaSort>("new");
  const [format, setFormat] = useState<"all" | MediaFormatFilter>("all");

  const [stats, setStats] = useState<MediaStats | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [drawerItem, setDrawerItem] = useState<MediaItem | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const fetchPage = useCallback(
    async (targetPage: number, q: string, s: MediaSort, fmt: "all" | MediaFormatFilter) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        const res = await mediaApi.listMedia({
          page: targetPage,
          size: PAGE_SIZE,
          q,
          sort: s,
          format: fmt === "all" ? undefined : fmt,
        });
        if (ctrl.signal.aborted) return;
        setItems((prev) => (targetPage === 0 ? res.items : [...prev, ...res.items]));
        setTotal(res.total);
        setHasMore(res.hasMore);
        setPage(res.page);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        const msg = err instanceof AdminApiError ? err.message : "라이브러리를 불러오지 못했습니다";
        setError(msg);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    },
    [],
  );

  // q 디바운스 + sort/format 변경 시 0페이지 재조회.
  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPage(0, query.trim(), sort, format);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, sort, format, fetchPage]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await mediaApi.getMediaStats());
    } catch {
      // 통계 실패는 치명적 아님 — 카드만 비움.
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 시 통계 fetch(외부 시스템 동기화)
    void loadStats();
  }, [loadStats]);

  const loadMore = useCallback(() => {
    if (hasMore && !loading) void fetchPage(page + 1, query.trim(), sort, format);
  }, [hasMore, loading, page, query, sort, format, fetchPage]);

  // ── 액션 ────────────────────────────────────────────────────
  const toggleBookmark = useCallback(
    async (m: MediaItem) => {
      const next = !m.bookmarked;
      const apply = (list: MediaItem[]) =>
        list.map((x) => (x.id === m.id ? { ...x, bookmarked: next } : x));
      setItems(apply);
      setDrawerItem((prev) => (prev && prev.id === m.id ? { ...prev, bookmarked: next } : prev));
      try {
        await mediaApi.setBookmark(m.id, next);
      } catch (err) {
        const revert = (list: MediaItem[]) =>
          list.map((x) => (x.id === m.id ? { ...x, bookmarked: m.bookmarked } : x));
        setItems(revert);
        setDrawerItem((prev) =>
          prev && prev.id === m.id ? { ...prev, bookmarked: m.bookmarked } : prev,
        );
        const msg = err instanceof AdminApiError ? err.message : "북마크 변경에 실패했습니다";
        toast(msg, "err");
      }
    },
    [toast],
  );

  const onAltSaved = useCallback((id: number, alt: string) => {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, alt } : x)));
    setDrawerItem((prev) => (prev && prev.id === id ? { ...prev, alt } : prev));
  }, []);

  const onDeleted = useCallback((id: number) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
    setTotal((t) => Math.max(0, t - 1));
    setDrawerItem(null);
    void loadStats();
  }, [loadStats]);

  const onUpload = useCallback(
    async (input: MediaUploadInput): Promise<boolean> => {
      try {
        const res = await uploadApi.uploadImage(input.file, {
          alt: input.alt,
          filename: input.filename,
          format: input.format,
          usage: "body",
        });
        const m: MediaItem = {
          id: res.id,
          url: res.url,
          variants: res.variants,
          alt: res.alt,
          width: res.width,
          height: res.height,
          format: res.format,
          sizeBytes: res.sizeBytes,
          filename: res.filename,
          createdAt: res.createdAt,
          bookmarked: false,
        };
        // dedup prepend(같은 id 면 교체).
        setItems((prev) => [m, ...prev.filter((x) => x.id !== m.id)]);
        setTotal((t) => t + 1);
        void loadStats();
        toast(`“${m.filename}” 업로드됨`);
        return true;
      } catch (err) {
        const msg = err instanceof AdminApiError ? err.message : "이미지 업로드 실패";
        toast(msg, "err");
        return false;
      }
    },
    [loadStats, toast],
  );

  const isSearching = query.trim().length > 0 || format !== "all";
  const showSkeleton = loading && items.length === 0;
  const empty = !loading && items.length === 0;

  const cards = useMemo(
    () =>
      items.map((m) => (
        <button
          key={m.id}
          type="button"
          className="ml-card"
          onClick={() => setDrawerItem(m)}
          title={m.filename}
        >
          <div className="ml-thumb">
            {/* 사용자 업로드 썸네일 — next/image 비대상 의도적 img. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.variants.thumb || m.url} alt="" />
            {fmtLabel(m) && <span className="ml-fmt">{fmtLabel(m)}</span>}
            <span
              role="button"
              tabIndex={-1}
              className={`ml-bm${m.bookmarked ? " on" : ""}`}
              aria-label={m.bookmarked ? "북마크 해제" : "북마크"}
              title={m.bookmarked ? "북마크 해제" : "북마크"}
              onClick={(e) => {
                e.stopPropagation();
                void toggleBookmark(m);
              }}
            >
              <IconBookmark filled={m.bookmarked} />
            </span>
          </div>
          <div className="ml-info">
            <div className="ml-name">{m.filename}</div>
            <div className="ml-meta">{metaLine(m)}</div>
          </div>
        </button>
      )),
    [items, toggleBookmark],
  );

  return (
    <AdminShell>
      <Topbar
        title="미디어 라이브러리"
        actions={
          <button type="button" className="btn primary" onClick={() => setUploadOpen(true)}>
            <IconUpload />
            업로드
          </button>
        }
      />
      <main className="page-body">
        <div className="page-h">
          <h1>미디어 라이브러리</h1>
          <p>모든 글에서 업로드한 이미지를 한 곳에서 관리합니다.</p>
        </div>

        <div className="ml-stats">
          <div className="ml-stat">
            <b>{stats ? stats.totalCount.toLocaleString("ko-KR") : "—"}</b>
            <span>전체 이미지</span>
          </div>
          <div className="ml-stat">
            <b>{stats ? totalBytesMB(stats.totalBytes) : "—"}</b>
            <span>총 용량 (MB)</span>
          </div>
        </div>

        <div className="toolbar">
          <div className="search input-icon">
            <IconSearch />
            <input
              className="input"
              placeholder="파일명·대체 텍스트 검색"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="미디어 검색"
            />
          </div>
          <Select
            style={{ width: "auto" }}
            options={FORMAT_OPTIONS}
            value={format}
            onChange={(e) => setFormat(e.target.value as "all" | MediaFormatFilter)}
            aria-label="포맷 필터"
          />
          <Select
            style={{ width: "auto" }}
            options={SORT_OPTIONS}
            value={sort}
            onChange={(e) => setSort(e.target.value as MediaSort)}
            aria-label="정렬"
          />
        </div>

        {showSkeleton ? (
          <div className="ml-grid">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} radius="var(--radius-sm)" style={{ aspectRatio: "4 / 3", height: "auto" }} />
            ))}
          </div>
        ) : empty ? (
          <EmptyState
            icon={<IconImage />}
            title={
              error
                ? "불러오지 못했습니다"
                : isSearching
                  ? "검색 결과가 없습니다"
                  : "아직 업로드한 이미지가 없습니다"
            }
            description={
              error ??
              (isSearching
                ? "조건과 일치하는 이미지가 없습니다."
                : "첫 이미지를 업로드해 라이브러리를 시작하세요.")
            }
            action={
              !error && !isSearching ? (
                <button type="button" className="btn sm primary" onClick={() => setUploadOpen(true)}>
                  <IconUpload />
                  이미지 업로드
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="ml-grid">{cards}</div>
            {hasMore && (
              <button
                type="button"
                className="btn ml-more"
                onClick={loadMore}
                disabled={loading}
              >
                {loading ? "불러오는 중…" : `더 보기 (${total - items.length}개 남음)`}
              </button>
            )}
          </>
        )}
      </main>

      <MediaUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        accept={ACCEPT}
        onUpload={onUpload}
      />

      <MediaDrawer
        item={drawerItem}
        onClose={() => setDrawerItem(null)}
        onAltSaved={onAltSaved}
        onToggleBookmark={(m) => void toggleBookmark(m)}
        onDeleted={onDeleted}
      />
    </AdminShell>
  );
}
