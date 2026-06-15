/*
 * 미디어 라이브러리 상태 훅 (M13 — editor-media-permanent.js 의 영구 모델 이식).
 *
 * 책임:
 *  - DB 목록(GET /api/admin/media) 페이징 누적·검색(q 디바운스, 검색 시 page 리셋).
 *  - 본문 figure img src 집합(usedUrls) 추적 — editor 트랜잭션마다 재계산(D2b URL 기준).
 *  - 본문 등장 순서 docMedia(사이드 패널·이 글 탭) 파생.
 *  - 액션: insert(본문 figure 삽입), locate(본문 위치 플래시), delete(409 가드 → 토스트),
 *    upload(포맷·파일명·alt → uploadImage → 목록 prepend + 본문 삽입).
 *
 * editor 가 만드는 figure 의 src 는 항상 media.url(variants.body 가 아니라 정규 url) 로 고정해
 * usedUrls 매칭이 성립하게 한다(D2). 업로드 직후 라운드트립도 src=url 로 통일.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { mediaApi, uploadApi, AdminApiError } from "@/lib/admin";
import type { ImageFormat, MediaItem, UploadUsage } from "@/lib/admin";
import { useToast } from "@/components/admin";

const PAGE_SIZE = 24;
const SEARCH_DEBOUNCE_MS = 250;

export interface MediaUploadInput {
  file: File;
  alt: string;
  filename: string;
  format: ImageFormat;
}

export interface MediaLibraryState {
  items: MediaItem[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  query: string;
  setQuery: (q: string) => void;
  loadMore: () => void;
  reload: () => void;
  /** 본문 figure img src 집합(D2b). */
  usedUrls: Set<string>;
  /** 본문 등장 순서 미디어(사이드 패널·이 글 탭). */
  docMedia: MediaItem[];
  /** 북마크 탭 데이터(GET ?bookmarked=true). 탭 활성 시 로드(M17). */
  bookmarkItems: MediaItem[];
  bookmarkTotal: number;
  bookmarkHasMore: boolean;
  bookmarkLoading: boolean;
  bookmarkError: string | null;
  /** 북마크 탭 진입·검색어 변경 시 0페이지 재조회. */
  loadBookmarks: () => void;
  /** 북마크 탭 더 보기. */
  loadMoreBookmarks: () => void;
  /** 북마크 토글(낙관적 — items·bookmarkItems·docMedia 일관 갱신). 성공 true. */
  toggleBookmark: (m: MediaItem) => Promise<boolean>;
  /** 본문에 figure 삽입(캡션은 alt 기본). */
  insert: (m: MediaItem) => void;
  /** 본문 위치로 스크롤·플래시. */
  locate: (url: string) => void;
  /** 업로드 → 목록 prepend + 본문 삽입. 성공 시 삽입된 MediaItem 반환. */
  upload: (input: MediaUploadInput, usage?: UploadUsage) => Promise<MediaItem | null>;
  /** 삭제(409 가드는 백엔드 — 여기선 토스트 처리). 성공 true. */
  remove: (m: MediaItem) => Promise<boolean>;
}

interface BodyFigure {
  url: string;
  alt: string;
  mediaId: number | null;
}

interface BodyScan {
  urls: string[];
  nodes: BodyFigure[];
}

/** 본문 figure/image 를 등장 순서로 수집(중복 제거). */
function scanBody(editor: Editor | null): BodyScan {
  if (!editor) return { urls: [], nodes: [] };
  const nodes: BodyFigure[] = [];
  const seen = new Set<string>();
  editor.state.doc.descendants((node) => {
    if (node.type.name === "ttFigure") {
      const src = (node.attrs.src as string) || "";
      if (src && !seen.has(src)) {
        seen.add(src);
        nodes.push({
          url: src,
          alt: (node.attrs.alt as string) || "",
          mediaId: typeof node.attrs.mediaId === "number" ? node.attrs.mediaId : null,
        });
      }
    }
    // image(레거시 plain img) 도 사용 판정에 포함 — 과거 본문 호환(D6 백필 없음이나 표시는 함).
    if (node.type.name === "image") {
      const src = (node.attrs.src as string) || "";
      if (src && !seen.has(src)) {
        seen.add(src);
        nodes.push({ url: src, alt: (node.attrs.alt as string) || "", mediaId: null });
      }
    }
    return true;
  });
  return { urls: nodes.map((n) => n.url), nodes };
}

export function useMediaLibrary(editor: Editor | null): MediaLibraryState {
  const { toast } = useToast();

  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQueryState] = useState("");

  // 본문 figure/image 스캔 — 에디터 트랜잭션마다 재계산.
  const [bodyScan, setBodyScan] = useState<BodyScan>({ urls: [], nodes: [] });
  useEffect(() => {
    if (!editor) return;
    const update = () => setBodyScan(scanBody(editor));
    update();
    editor.on("transaction", update);
    return () => {
      editor.off("transaction", update);
    };
  }, [editor]);

  const usedUrls = useMemo(() => new Set(bodyScan.urls), [bodyScan]);

  // 목록 조회(page 0 = 교체, 그 외 = 누적). q 변경 시 page 0 으로 리셋.
  const abortRef = useRef<AbortController | null>(null);
  const fetchPage = useCallback(
    async (targetPage: number, q: string) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        const res = await mediaApi.listMedia({ page: targetPage, size: PAGE_SIZE, q });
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

  // q 디바운스 → page 0 재조회.
  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPage(0, query.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, fetchPage]);

  const setQuery = useCallback((q: string) => setQueryState(q), []);
  const loadMore = useCallback(() => {
    if (hasMore && !loading) void fetchPage(page + 1, query.trim());
  }, [hasMore, loading, page, query, fetchPage]);
  const reload = useCallback(() => {
    void fetchPage(0, query.trim());
  }, [fetchPage, query]);

  // ── 북마크 탭 데이터 소스(별도 페이징·검색 공유) ───────────────
  const [bookmarkItems, setBookmarkItems] = useState<MediaItem[]>([]);
  const [bookmarkTotal, setBookmarkTotal] = useState(0);
  const [bookmarkHasMore, setBookmarkHasMore] = useState(false);
  const [bookmarkPage, setBookmarkPage] = useState(0);
  const [bookmarkLoading, setBookmarkLoading] = useState(false);
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);
  const bookmarkAbortRef = useRef<AbortController | null>(null);

  const fetchBookmarkPage = useCallback(async (targetPage: number, q: string) => {
    bookmarkAbortRef.current?.abort();
    const ctrl = new AbortController();
    bookmarkAbortRef.current = ctrl;
    setBookmarkLoading(true);
    setBookmarkError(null);
    try {
      const res = await mediaApi.listMedia({
        page: targetPage,
        size: PAGE_SIZE,
        q,
        bookmarked: true,
      });
      if (ctrl.signal.aborted) return;
      setBookmarkItems((prev) => (targetPage === 0 ? res.items : [...prev, ...res.items]));
      setBookmarkTotal(res.total);
      setBookmarkHasMore(res.hasMore);
      setBookmarkPage(res.page);
    } catch (err) {
      if (ctrl.signal.aborted) return;
      const msg = err instanceof AdminApiError ? err.message : "북마크를 불러오지 못했습니다";
      setBookmarkError(msg);
    } finally {
      if (!ctrl.signal.aborted) setBookmarkLoading(false);
    }
  }, []);

  const loadBookmarks = useCallback(() => {
    void fetchBookmarkPage(0, query.trim());
  }, [fetchBookmarkPage, query]);
  const loadMoreBookmarks = useCallback(() => {
    if (bookmarkHasMore && !bookmarkLoading) {
      void fetchBookmarkPage(bookmarkPage + 1, query.trim());
    }
  }, [bookmarkHasMore, bookmarkLoading, bookmarkPage, query, fetchBookmarkPage]);

  // 북마크 토글 — 낙관적 갱신(items·bookmarkItems 동기), 실패 시 롤백.
  const toggleBookmark = useCallback(
    async (m: MediaItem): Promise<boolean> => {
      const next = !m.bookmarked;
      const apply = (list: MediaItem[]) =>
        list.map((x) => (x.id === m.id ? { ...x, bookmarked: next } : x));
      // 낙관적: items 갱신 + bookmarkItems 는 추가/제거.
      setItems(apply);
      setBookmarkItems((prev) => {
        if (next) {
          const updated = { ...m, bookmarked: true };
          return prev.some((x) => x.id === m.id)
            ? apply(prev)
            : [updated, ...prev];
        }
        return prev.filter((x) => x.id !== m.id);
      });
      setBookmarkTotal((t) => Math.max(0, t + (next ? 1 : -1)));
      try {
        await mediaApi.setBookmark(m.id, next);
        return true;
      } catch (err) {
        // 롤백.
        const revert = (list: MediaItem[]) =>
          list.map((x) => (x.id === m.id ? { ...x, bookmarked: m.bookmarked } : x));
        setItems(revert);
        setBookmarkItems((prev) => {
          if (m.bookmarked) {
            return prev.some((x) => x.id === m.id)
              ? revert(prev)
              : [{ ...m }, ...prev];
          }
          return prev.filter((x) => x.id !== m.id);
        });
        setBookmarkTotal((t) => Math.max(0, t + (next ? -1 : 1)));
        const msg = err instanceof AdminApiError ? err.message : "북마크 변경에 실패했습니다";
        toast(msg, "err");
        return false;
      }
    },
    [toast],
  );

  // 본문 등장 순서 docMedia — bodyScan.nodes 순서대로 파생.
  // items 에 있으면 풍부한 메타(포맷·크기 등)를 사용하고,
  // 아직 로드되지 않은 페이지의 항목은 figure 노드 attrs 에서 직접 최소 MediaItem 을 구성
  // → items 페이지 로드 여부와 무관하게 본문 사용 현황이 정확히 표시됨(blind-spot 해소).
  const docMedia = useMemo((): MediaItem[] => {
    const byUrl = new Map(items.map((m) => [m.url, m]));
    return bodyScan.nodes.map(({ url, alt, mediaId }) => {
      const existing = byUrl.get(url);
      if (existing) return existing;
      // 로드된 pages 에 없는 경우 — figure attrs 에서 최소 MediaItem 구성.
      return {
        id: mediaId ?? 0,
        url,
        variants: { thumb: url, body: url, large: url },
        alt,
        width: 0,
        height: 0,
        format: "",
        sizeBytes: 0,
        filename: url.split("/").pop() ?? url,
        createdAt: "",
        bookmarked: false,
      } satisfies MediaItem;
    });
  }, [bodyScan, items]);

  // ── 액션 ────────────────────────────────────────────────────
  const insert = useCallback(
    (m: MediaItem) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .setFigure({ src: m.url, alt: m.alt, mediaId: m.id, caption: "" })
        .run();
      const label = m.filename.length > 22 ? `${m.filename.slice(0, 22)}…` : m.filename;
      toast(`“${label}” 본문에 삽입됨`);
    },
    [editor, toast],
  );

  const locate = useCallback(
    (url: string) => {
      if (!editor) return;
      let pos: number | null = null;
      editor.state.doc.descendants((node, p) => {
        if (pos != null) return false;
        if (
          (node.type.name === "ttFigure" || node.type.name === "image") &&
          (node.attrs.src as string) === url
        ) {
          pos = p;
          return false;
        }
        return true;
      });
      if (pos == null) return;
      editor.chain().focus().setNodeSelection(pos).scrollIntoView().run();
      // 1.6s amber glow flash — reflow trick restarts animation if already running.
      const dom = editor.view.nodeDOM(pos);
      if (dom instanceof HTMLElement) {
        dom.classList.remove("media-flash");
        void dom.offsetWidth; // force reflow to restart animation
        dom.classList.add("media-flash");
        setTimeout(() => dom.classList.remove("media-flash"), 1600);
      }
    },
    [editor],
  );

  const upload = useCallback(
    async (input: MediaUploadInput, usage: UploadUsage = "body"): Promise<MediaItem | null> => {
      try {
        const res = await uploadApi.uploadImage(input.file, {
          alt: input.alt,
          filename: input.filename,
          format: input.format,
          usage,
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
        // 목록에 prepend(중복 dedup — 같은 id 면 교체). 본문 업로드면 figure 삽입.
        setItems((prev) => [m, ...prev.filter((x) => x.id !== m.id)]);
        setTotal((t) => t + 1);
        if (usage === "body" && editor) {
          editor
            .chain()
            .focus()
            .setFigure({ src: m.url, alt: m.alt, mediaId: m.id, caption: "" })
            .run();
        }
        return m;
      } catch (err) {
        const msg = err instanceof AdminApiError ? err.message : "이미지 업로드 실패";
        toast(msg, "err");
        return null;
      }
    },
    [editor, toast],
  );

  const remove = useCallback(
    async (m: MediaItem): Promise<boolean> => {
      try {
        await mediaApi.deleteMedia(m.id);
        // 본문에서도 같은 url figure 제거(이 글 사용 중이었으면).
        if (editor) {
          const tr = editor.state.tr;
          const toDelete: { from: number; to: number }[] = [];
          editor.state.doc.descendants((node, pos) => {
            if (
              (node.type.name === "ttFigure" || node.type.name === "image") &&
              (node.attrs.src as string) === m.url
            ) {
              toDelete.push({ from: pos, to: pos + node.nodeSize });
            }
            return true;
          });
          // 뒤에서부터 삭제(위치 보존).
          for (let i = toDelete.length - 1; i >= 0; i--) {
            tr.delete(toDelete[i].from, toDelete[i].to);
          }
          if (toDelete.length > 0) editor.view.dispatch(tr);
        }
        setItems((prev) => prev.filter((x) => x.id !== m.id));
        setBookmarkItems((prev) => prev.filter((x) => x.id !== m.id));
        if (m.bookmarked) setBookmarkTotal((t) => Math.max(0, t - 1));
        setTotal((t) => Math.max(0, t - 1));
        toast(`“${m.filename}” 라이브러리에서 삭제됨`, "err");
        return true;
      } catch (err) {
        if (err instanceof AdminApiError && err.status === 409) {
          toast("다른 글에서 사용 중이라 삭제할 수 없습니다", "err");
        } else {
          const msg = err instanceof AdminApiError ? err.message : "삭제에 실패했습니다";
          toast(msg, "err");
        }
        return false;
      }
    },
    [editor, toast],
  );

  return {
    items,
    total,
    hasMore,
    loading,
    error,
    query,
    setQuery,
    loadMore,
    reload,
    usedUrls,
    docMedia,
    bookmarkItems,
    bookmarkTotal,
    bookmarkHasMore,
    bookmarkLoading,
    bookmarkError,
    loadBookmarks,
    loadMoreBookmarks,
    toggleBookmark,
    insert,
    locate,
    upload,
    remove,
  };
}
