/*
 * 글 에디터 오케스트레이터 (M6 — T6.20, screen-spec §5.4).
 *
 * new(생성)·[id]/edit(수정) 공통. sticky 헤더(제목·레이아웃·리뷰 토글·자동저장·액션) +
 * 2컬럼(좌: 본문/리뷰폼, 우: 설정/SEO). 자동저장(디바운스 PUT, status 유지),
 * slug 자동생성, 발행 플로우(확인 모달 → create/update), 미리보기(프리뷰 토큰 새 탭).
 *
 * 상태 모델:
 *  - form(PostFormState) 단일 소스. body 는 TipTap onChange 로 갱신.
 *  - postId: 신규는 첫 저장 후 확보(이후 자동저장은 PUT). dirty 로 미저장 변경 추적.
 *  - autoSavedAt: "자동저장됨 · HH:MM" 표시.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AdminShell,
  Topbar,
  Segment,
  ConfirmDialog,
  useToast,
  IconEye,
} from "@/components/admin";
import { postsApi, AdminApiError } from "@/lib/admin";
import type { AdminPostDetail } from "@/lib/admin";
import type { CategoryDto } from "@/lib/types";
import { SITE_URL } from "@/lib/site";

import { BodyEditor } from "./BodyEditor";
import { ReviewForm } from "./ReviewForm";
import { SettingsPanel, SeoPanel } from "./SidePanels";
import { MediaPanel } from "./MediaPanel";
import { MediaContext, type MediaController } from "./media-context";
import { PreviewPane } from "./PreviewPane";
import type { PostFormState } from "./form-types";
import { emptyForm } from "./form-types";
import { buildWriteRequest, detailToForm } from "./map-request";
import { slugify } from "./slug";
import { formatKstHuman, isFutureKst } from "./datetime";

const AUTOSAVE_DELAY = 2500;

export function PostEditor({
  initial,
  categories,
}: {
  /** 편집 로드 — 없으면 신규(new). */
  initial?: AdminPostDetail;
  categories: CategoryDto[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [form, setForm] = useState<PostFormState>(() =>
    initial ? detailToForm(initial) : emptyForm(),
  );
  const [postId, setPostId] = useState<number | null>(initial?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const [autoSavedAt, setAutoSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [reviewWarnOpen, setReviewWarnOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  // 미디어 라이브러리 컨트롤러 — BodyEditor 가 publish, MediaPanel 이 consume(M13).
  const [mediaController, setMediaController] = useState<MediaController | null>(null);

  // 사용자가 slug 를 직접 편집했는지 — 편집 후엔 제목 자동생성 잠금.
  const slugTouched = useRef(Boolean(initial?.slug));

  // 자동저장 디바운스 타이머 + in-flight 락(saving state 는 비동기라 레이스 방지엔 부족).
  // 모든 save 경로가 이 ref 로 직렬화된다(자동저장·명시 저장·발행·미리보기).
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);

  // editor-head 실제 높이 측정 → --editor-head-h 동적 설정(M19.3 보정).
  // 제목 줄바꿈·발췌(dek) 입력 등으로 헤더 높이가 가변이라 고정 116px 근사로는 sticky 툴바가
  // 헤더 뒤로 가려진다. ResizeObserver 로 실측해 toolbar offset(top)을 정확히 맞춘다.
  const headRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const head = headRef.current;
    const scope = head?.parentElement; // .page-body — 툴바도 이 하위라 var 상속.
    if (!head || !scope) return;
    const apply = () =>
      scope.style.setProperty("--editor-head-h", `${head.offsetHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(head);
    return () => ro.disconnect();
  }, []);

  const patch = useCallback((p: Partial<PostFormState>) => {
    setForm((prev) => ({ ...prev, ...p }));
    setDirty(true);
  }, []);

  // 제목 → slug 자동생성(사용자가 slug 를 손대기 전까지).
  const setTitle = useCallback((title: string) => {
    setForm((prev) => ({
      ...prev,
      title,
      slug: slugTouched.current ? prev.slug : slugify(title),
    }));
    setDirty(true);
  }, []);

  const setSlug = useCallback((slug: string) => {
    slugTouched.current = true;
    patch({ slug });
  }, [patch]);

  const setBody = useCallback((body: string) => {
    setForm((prev) => ({ ...prev, body }));
    setDirty(true);
  }, []);

  // ── 저장 코어 ───────────────────────────────────────────────
  // forStatus 미지정 = 자동저장(현재 status 유지). 지정 시 명시 저장(임시/발행).
  const save = useCallback(
    async (
      forStatus?: "DRAFT" | "PUBLISHED",
      opts: { silent?: boolean } = {},
    ): Promise<AdminPostDetail | null> => {
      // 발행/명시 저장엔 필수 검증. 자동저장(forStatus 없음)은 최소 검증만.
      if (forStatus) {
        if (!form.title.trim()) {
          toast("제목을 입력하세요", "err");
          return null;
        }
        if (form.categoryId == null) {
          toast("카테고리를 선택하세요", "err");
          return null;
        }
      } else if (form.categoryId == null || !form.title.trim()) {
        // 자동저장 전제 미달(신규 초안 직후) — 조용히 보류.
        return null;
      }

      // in-flight 락 — 진행 중이면 중복 저장 차단(자동저장·명시 저장 레이스 방지).
      if (savingRef.current) return null;
      savingRef.current = true;
      // 대기 중인 자동저장 타이머를 취소(이 저장이 그 변경을 포함).
      if (autoTimer.current) {
        clearTimeout(autoTimer.current);
        autoTimer.current = null;
      }

      const body = buildWriteRequest(form, forStatus);
      setSaving(true);
      try {
        let detail: AdminPostDetail;
        if (postId == null) {
          const created = await postsApi.createPost(body);
          setPostId(created.id);
          setForm((prev) => ({ ...prev, slug: created.slug }));
          // URL 을 편집 경로로 교체(새로고침 보존).
          window.history.replaceState(null, "", `/admin/posts/${created.id}/edit`);
          // 생성 직후 정식 상세를 재로드해 캐스트 없이 AdminPostDetail 반환.
          detail = await postsApi.getPost(created.id);
        } else {
          detail = await postsApi.updatePost(postId, body);
        }
        setDirty(false);
        const now = new Date();
        setAutoSavedAt(
          `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
        );
        if (!opts.silent) {
          const wasScheduled =
            forStatus === "PUBLISHED" && isFutureKst(form.schedule);
          toast(
            forStatus === "PUBLISHED"
              ? wasScheduled
                ? "예약 발행이 설정되었습니다"
                : "발행되었습니다"
              : "임시저장되었습니다",
          );
        }
        return detail;
      } catch (err) {
        const msg =
          err instanceof AdminApiError ? err.message : "저장 중 오류가 발생했습니다";
        if (!opts.silent) toast(msg, "err");
        return null;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [form, postId, toast],
  );

  // ── 자동저장(디바운스) ──────────────────────────────────────
  // dirty 가 되면 일정 시간 후 status 유지 저장(silent). 진행 중 저장이 있으면 save 가 보류한다.
  useEffect(() => {
    if (!dirty) return;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = setTimeout(() => {
      // 자동저장은 status 변경 없이(현재 status). 발행 글이 자동저장으로 강등되지 않게.
      void save(undefined, { silent: true });
    }, AUTOSAVE_DELAY);
    return () => {
      if (autoTimer.current) clearTimeout(autoTimer.current);
    };
  }, [dirty, save]);

  // 페이지 이탈 경고(미저장 변경).
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  // ── 리뷰 토글 ───────────────────────────────────────────────
  // OFF→ON 즉시. ON→OFF 는 입력값이 있으면 경고 모달(X-33).
  const hasReviewData = useMemo(() => {
    const r = form.review;
    return (
      r.scoreBars.length > 0 ||
      r.pros.length > 0 ||
      r.cons.length > 0 ||
      r.quickSpecs.length > 0 ||
      r.specRows.length > 0 ||
      r.verdictTitle.trim() !== "" ||
      r.verdictSummary.trim() !== "" ||
      r.subjectName.trim() !== "" ||
      Number(r.overallScore) > 0
    );
  }, [form.review]);

  const toggleReview = useCallback(() => {
    if (form.isReview) {
      if (hasReviewData) {
        setReviewWarnOpen(true);
        return;
      }
      patch({ isReview: false });
    } else {
      patch({ isReview: true });
    }
  }, [form.isReview, hasReviewData, patch]);

  const confirmRemoveReview = useCallback(() => {
    setForm((prev) => ({ ...prev, isReview: false, review: emptyForm().review }));
    setDirty(true);
    setReviewWarnOpen(false);
  }, []);

  // ── 미리보기(프리뷰 토큰 새 탭) ─────────────────────────────
  const openPreview = useCallback(async () => {
    // 저장되지 않았으면 먼저 저장(status 유지)해 id 확보.
    let id = postId;
    if (id == null || dirty) {
      const detail = await save(undefined, { silent: true });
      if (!detail) {
        toast("미리보기 전에 제목·카테고리를 입력하세요", "err");
        return;
      }
      id = detail.id;
    }
    if (id == null) return;
    try {
      const { token } = await postsApi.previewToken(id);
      window.open(`${SITE_URL}/preview/${token}`, "_blank", "noopener");
    } catch (err) {
      const msg = err instanceof AdminApiError ? err.message : "프리뷰 토큰 발급 실패";
      toast(msg, "err");
    }
  }, [postId, dirty, save, toast]);

  // ── 발행 플로우 ─────────────────────────────────────────────
  const doPublish = useCallback(async () => {
    setPublishOpen(false);
    const detail = await save("PUBLISHED");
    if (detail) {
      // 발행 후 글 목록으로(캐시 무효화는 백엔드가 수행).
      router.push("/admin/posts");
    }
  }, [save, router]);

  const scheduled = form.schedule !== "" && isFutureKst(form.schedule);

  // ── 렌더 ────────────────────────────────────────────────────
  const titleFallback = form.title;

  return (
    <AdminShell>
      <Topbar
        title={initial ? "글 편집" : "새 글 작성"}
        breadcrumb={
          <>
            <a href="/admin/posts">글 목록</a> › {initial ? "편집" : "새 글"}
          </>
        }
        dirty={dirty}
      />

      <main className="page-body">
        {/* sticky 에디터 헤더 — 높이를 ResizeObserver 로 실측해 툴바 offset 보정(headRef). */}
        <div className="editor-head" ref={headRef}>
          <input
            className="input title-input"
            placeholder="제목을 입력하세요"
            value={form.title}
            onChange={(e) => setTitle(e.target.value)}
          />
          {/* 발췌(dek) — 제목 바로 아래(M19.1). 목록·상단 노출 요약문. */}
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label">
              발췌 (dek) <span className="count">{form.dek.length}/200</span>
            </label>
            <textarea
              className="textarea"
              maxLength={200}
              placeholder="목록과 상단에 노출되는 요약문"
              value={form.dek}
              onChange={(e) => patch({ dek: e.target.value })}
            />
          </div>
          <div className="row">
            <div className="flex items-center gap-8">
              <span className="label" style={{ margin: 0 }}>레이아웃</span>
              <Segment
                value={form.layout}
                onChange={(v) => patch({ layout: v })}
                options={[
                  { value: "STANDARD", label: "일반" },
                  { value: "SINGLE", label: "싱글페이지" },
                ]}
              />
            </div>

            <div className="flex items-center gap-8">
              <button
                type="button"
                className={`cbx${form.isReview ? " on" : ""}`}
                role="checkbox"
                aria-checked={form.isReview}
                aria-label="리뷰 항목"
                onClick={toggleReview}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                  <path d="M5 13l4 4L19 7" />
                </svg>
              </button>
              <span
                className="label"
                style={{ margin: 0, cursor: "pointer" }}
                onClick={toggleReview}
              >
                리뷰 항목
              </span>
            </div>

            {autoSavedAt && (
              <div className="autosave">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M20 6L9 17l-5-5" />
                </svg>
                자동저장됨 · {autoSavedAt}
              </div>
            )}

            <div className="flex items-center gap-8" style={{ marginLeft: "auto" }}>
              <button type="button" className="btn" onClick={() => setShowPreview((s) => !s)}>
                {showPreview ? "편집" : "본문 미리보기"}
              </button>
              <button type="button" className="btn" onClick={openPreview} disabled={saving}>
                <IconEye />
                미리보기
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => save("DRAFT")}
                disabled={saving}
              >
                임시저장
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => setPublishOpen(true)}
                disabled={saving}
              >
                발행
              </button>
            </div>
          </div>
        </div>

        {/* 2컬럼 */}
        <div className="editor-grid">
          <div className="editor-panel">
            {showPreview ? (
              <PreviewPane form={form} />
            ) : (
              <>
                {form.isReview && (
                  <ReviewForm
                    value={form.review}
                    onChange={(review) => patch({ review })}
                    titleFallback={titleFallback}
                  />
                )}
                <BodyEditor
                  value={form.body}
                  onChange={setBody}
                  onMediaController={setMediaController}
                />
              </>
            )}
          </div>

          <div className="editor-side">
            <SettingsPanel
              form={form}
              patch={patch}
              onSlugChange={setSlug}
              categories={categories}
              excludeId={postId ?? undefined}
            />
            {mediaController && (
              <MediaContext.Provider value={mediaController}>
                <MediaPanel />
              </MediaContext.Provider>
            )}
            <SeoPanel form={form} patch={patch} />
          </div>
        </div>
      </main>

      {/* 발행 확인 모달 */}
      <ConfirmDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={doPublish}
        title="글 발행"
        message={
          scheduled
            ? `예약 발행 일시(${formatKstHuman(form.schedule)})에 자동 발행됩니다.`
            : "지금 이 글을 발행하시겠습니까? 공개 사이트에 즉시 노출됩니다."
        }
        confirmLabel={scheduled ? "예약 발행" : "발행"}
        pending={saving}
      />

      {/* 리뷰 해제 경고(X-33) */}
      <ConfirmDialog
        open={reviewWarnOpen}
        onClose={() => setReviewWarnOpen(false)}
        onConfirm={confirmRemoveReview}
        title="리뷰 항목 해제"
        message="리뷰 항목을 해제하면 입력한 점수·장단점·스펙 정보가 삭제됩니다. 계속하시겠습니까?"
        confirmLabel="해제하고 삭제"
        danger
      />
    </AdminShell>
  );
}
