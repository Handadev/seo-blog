/*
 * 관리자 카테고리 관리 (M7 — T7.6). screen-spec §5.7, 레퍼런스 admin/categories.html,
 * api-spec §5.4.
 *
 * 테이블(드래그 정렬·색상칩·이름·slug·서브탭·RowMenu) + 추가/편집 Modal(이름·slug·
 * 색 oklch 스와치+직접입력·정렬순서·설명 ≤300자·subTags 태그선택) + 삭제 ConfirmDialog
 * (연결 글 있으면 409 → "다른 카테고리로 이동 후 삭제" 안내).
 *
 * 정렬: 가벼운 구현 — 드래그 핸들(HTML5 draggable)로 행 재배치 후 reorderCategories
 * (원자 재정렬, 0-based). 키보드 접근성을 위해 RowMenu 에 "위로/아래로" 항목도 제공.
 *
 * "글 수"(postCount)는 admin 응답(AdminCategoryDto)이 제공한다(상태 무관 전체 글 수).
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminShell,
  Topbar,
  Table,
  Modal,
  ConfirmDialog,
  RowMenu,
  EmptyState,
  Skeleton,
  useToast,
  IconPlus,
  IconFolder,
  IconEdit,
  IconTrash,
} from "@/components/admin";
import { AdminApiError } from "@/lib/admin/client";
import {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  reorderCategories,
  type AdminCategory,
  type CategoryWriteRequest,
} from "@/lib/admin/categories";
import { listTags, type AdminTag } from "@/lib/admin/tags";
import { slugify } from "@/lib/admin/slug";
import {
  toAdminBlocks,
  toWireBlocks,
  nextUid,
  type AdminHomeBlock,
} from "@/lib/admin/home-layout";
import { LayoutBuilder } from "@/components/admin/builder/LayoutBuilder";
import styles from "./categories.module.css";

/**
 * 빌더 초기 블록(M23) — 저장된 layout 이 비어있으면 기본 글목록 블록 1개를 시드한다(빈 화면 아님).
 * 운영자는 이 블록을 지워 순수 랜딩으로 만들 수 있다(빈 layout 저장 = 공개에서 다시 기본 글목록).
 */
function builderBlocks(layout: AdminHomeBlock[]): AdminHomeBlock[] {
  if (layout.length > 0) return layout;
  return [{ uid: nextUid(), type: "postList", enabled: true, opts: { display: "list" } }];
}

/** 추가 모달 색상 프리셋(oklch). 레퍼런스 스와치와 동형. */
const COLOR_PRESETS = [
  "oklch(0.6 0.13 250)",
  "oklch(0.62 0.15 300)",
  "oklch(0.68 0.158 60)",
  "oklch(0.6 0.13 160)",
  "oklch(0.58 0.2 25)",
  "oklch(0.62 0.12 210)",
];

const DESCRIPTION_MAX = 300;

interface FormState {
  name: string;
  slug: string;
  slugTouched: boolean;
  color: string;
  sortOrder: string;
  description: string;
  subTags: string[];
  /** 카테고리 레이아웃 빌더 블록(M20.2 — uid 포함). 빈 배열이면 공개 기본 렌더. */
  layout: AdminHomeBlock[];
}

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  slugTouched: false,
  color: COLOR_PRESETS[0],
  sortOrder: "",
  description: "",
  subTags: [],
  layout: [],
};

export default function AdminCategoriesPage() {
  const { toast } = useToast();

  const [rows, setRows] = useState<AdminCategory[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [allTags, setAllTags] = useState<AdminTag[]>([]);

  // 모달(추가/편집) — editing=null 이면 추가.
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategory | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // 삭제 확인.
  const [delTarget, setDelTarget] = useState<AdminCategory | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [delConflict, setDelConflict] = useState(false);

  // 드래그 정렬 상태.
  const dragId = useRef<number | null>(null);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const data = await listCategories();
      setRows(data);
    } catch {
      setRows([]);
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 서브탭 선택용 태그 목록(보조 — 실패해도 카테고리 관리는 동작).
  useEffect(() => {
    let alive = true;
    void listTags()
      .then((t) => {
        if (alive) setAllTags(t);
      })
      .catch(() => {
        /* 서브탭 피커는 보조 — 실패 시 빈 목록. */
      });
    return () => {
      alive = false;
    };
  }, []);

  // ── 모달 열기 ──
  const openAdd = useCallback(() => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      sortOrder: String(rows?.length ?? 0),
      layout: builderBlocks([]),
    });
    setFieldErr({});
    setModalOpen(true);
  }, [rows]);

  const openEdit = useCallback((c: AdminCategory) => {
    setEditing(c);
    setForm({
      name: c.name,
      slug: c.slug,
      slugTouched: true,
      color: c.color,
      sortOrder: String(c.sortOrder),
      description: c.description ?? "",
      subTags: [...c.subTags],
      // 응답 layout(HomeLayoutBlock[])을 빌더용(uid 부여)으로. 빈 layout 이면 기본 글목록 시드(M23).
      layout: builderBlocks(toAdminBlocks(c.layout ?? [])),
    });
    setFieldErr({});
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    if (!saving) setModalOpen(false);
  }, [saving]);

  // 이름 입력 시 slug 미수정 상태면 자동생성.
  const onNameChange = useCallback((name: string) => {
    setForm((f) => ({
      ...f,
      name,
      slug: f.slugTouched ? f.slug : slugify(name),
    }));
  }, []);

  const toggleSubTag = useCallback((slug: string) => {
    setForm((f) => ({
      ...f,
      subTags: f.subTags.includes(slug)
        ? f.subTags.filter((s) => s !== slug)
        : [...f.subTags, slug],
    }));
  }, []);

  // ── 저장(생성/수정) ──
  const save = useCallback(async () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "이름을 입력하세요.";
    if (!form.slug.trim()) errs.slug = "slug 를 입력하세요.";
    if (form.description.length > DESCRIPTION_MAX) {
      errs.description = `${DESCRIPTION_MAX}자를 초과할 수 없습니다.`;
    }
    if (Object.keys(errs).length > 0) {
      setFieldErr(errs);
      return;
    }

    const sortNum = Number(form.sortOrder);
    const body: CategoryWriteRequest = {
      slug: form.slug.trim(),
      name: form.name.trim(),
      color: form.color.trim(),
      sortOrder: Number.isFinite(sortNum) ? sortNum : 0,
      description: form.description.trim() || null,
      subTags: form.subTags,
      // 빌더 블록 → 와이어(uid 제거). 빈 배열이면 공개 기본 렌더.
      layout: toWireBlocks(form.layout),
    };

    setSaving(true);
    setFieldErr({});
    try {
      if (editing) {
        await updateCategory(editing.id, body);
        toast("카테고리를 수정했습니다");
      } else {
        await createCategory(body);
        toast("카테고리를 추가했습니다");
      }
      setModalOpen(false);
      await load();
    } catch (e) {
      if (e instanceof AdminApiError) {
        if (e.code === "CONFLICT") {
          setFieldErr({ slug: "이미 사용 중인 slug 입니다." });
        } else if (e.fields) {
          setFieldErr(e.fields);
        } else {
          toast(e.message || "저장에 실패했습니다", "err");
        }
      } else {
        toast("저장에 실패했습니다", "err");
      }
    } finally {
      setSaving(false);
    }
  }, [form, editing, load, toast]);

  // ── 삭제 ──
  const openDelete = useCallback((c: AdminCategory) => {
    setDelTarget(c);
    setDelConflict(false);
  }, []);

  const performDelete = useCallback(async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await deleteCategory(delTarget.id);
      toast("카테고리를 삭제했습니다");
      setDelTarget(null);
      await load();
    } catch (e) {
      if (e instanceof AdminApiError && e.status === 409) {
        // 연결 글 존재 — 모달을 유지하고 이동 안내로 전환.
        setDelConflict(true);
      } else {
        toast("삭제에 실패했습니다", "err");
      }
    } finally {
      setDeleting(false);
    }
  }, [delTarget, load, toast]);

  // ── 재정렬(드래그 + 위/아래) ──
  // 롤백 스냅샷은 함수형 업데이터로 캡처한다(stale 클로저 회피) — 낙관적 적용 직전의
  // 실제 상태를 ref 에 담아두고, 실패 시 그대로 복원한다.
  const rollbackSnapshot = useRef<AdminCategory[] | null>(null);
  const commitOrder = useCallback(
    async (ordered: AdminCategory[]) => {
      setReordering(true);
      setRows((prev) => {
        rollbackSnapshot.current = prev;
        return ordered; // 낙관적.
      });
      try {
        const updated = await reorderCategories(ordered.map((c) => c.id));
        setRows(updated);
      } catch {
        toast("순서 변경에 실패했습니다", "err");
        setRows(rollbackSnapshot.current);
      } finally {
        rollbackSnapshot.current = null;
        setReordering(false);
      }
    },
    [toast],
  );

  const move = useCallback(
    (id: number, dir: -1 | 1) => {
      if (!rows) return;
      const idx = rows.findIndex((c) => c.id === id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= rows.length) return;
      const reordered = [...rows];
      const [item] = reordered.splice(idx, 1);
      reordered.splice(next, 0, item);
      void commitOrder(reordered);
    },
    [rows, commitOrder],
  );

  const onDrop = useCallback(
    (targetId: number) => {
      if (!rows || dragId.current === null || dragId.current === targetId) {
        dragId.current = null;
        return;
      }
      const from = rows.findIndex((c) => c.id === dragId.current);
      const to = rows.findIndex((c) => c.id === targetId);
      dragId.current = null;
      if (from < 0 || to < 0) return;
      const reordered = [...rows];
      const [item] = reordered.splice(from, 1);
      reordered.splice(to, 0, item);
      void commitOrder(reordered);
    },
    [rows, commitOrder],
  );

  const summary = rows
    ? `총 ${rows.length}개의 카테고리`
    : "불러오는 중…";

  return (
    <AdminShell>
      <Topbar
        title="카테고리"
        actions={
          <button type="button" className="btn primary" onClick={openAdd}>
            <IconPlus />
            카테고리 추가
          </button>
        }
      />
      <main className="page-body narrow">
        <div className="page-h">
          <h1>카테고리</h1>
          <p>
            {summary} · 드래그 핸들로 순서를 바꾸면 공개 사이트 메뉴 순서에 반영됩니다.
          </p>
        </div>

        <div className="card">
          {rows === null ? (
            <div className="card-pad">
              <Skeleton height={20} style={{ marginBottom: 14 }} />
              <Skeleton height={20} style={{ marginBottom: 14 }} />
              <Skeleton height={20} />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<IconFolder />}
              title={
                loadError
                  ? "목록을 불러오지 못했습니다"
                  : "아직 카테고리가 없습니다"
              }
              description={
                loadError
                  ? "잠시 후 다시 시도해주세요."
                  : "첫 카테고리를 추가해보세요."
              }
              action={
                loadError ? (
                  <button type="button" className="btn" onClick={() => void load()}>
                    다시 시도
                  </button>
                ) : (
                  <button type="button" className="btn primary" onClick={openAdd}>
                    <IconPlus />
                    카테고리 추가
                  </button>
                )
              }
            />
          ) : (
            <Table
              columns={[
                { key: "drag", tight: true, label: "" },
                { key: "color", tight: true, label: "색상" },
                { key: "name", label: "이름" },
                { key: "slug", label: "slug" },
                { key: "subtags", label: "서브탭" },
                { key: "count", label: "글 수", numeric: true },
                { key: "menu", label: "" },
              ]}
            >
              {rows.map((c) => (
                <tr
                  key={c.id}
                  draggable={!reordering}
                  onDragStart={() => {
                    dragId.current = c.id;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => onDrop(c.id)}
                  className={styles.row}
                >
                  <td>
                    <span
                      className="drag-handle"
                      aria-label="드래그하여 순서 변경"
                      title="드래그하여 순서 변경"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="9" cy="6" r="1.4" />
                        <circle cx="15" cy="6" r="1.4" />
                        <circle cx="9" cy="12" r="1.4" />
                        <circle cx="15" cy="12" r="1.4" />
                        <circle cx="9" cy="18" r="1.4" />
                        <circle cx="15" cy="18" r="1.4" />
                      </svg>
                    </span>
                  </td>
                  <td>
                    <span
                      className="colorchip"
                      style={{ background: c.color, width: 18, height: 18 }}
                    />
                  </td>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td
                    className="mono faint"
                    style={{ fontSize: "12.5px" }}
                  >
                    {c.slug}
                  </td>
                  <td className="faint" style={{ fontSize: "12.5px" }}>
                    {c.subTags.length > 0 ? c.subTags.join(", ") : "—"}
                  </td>
                  <td className="num-col tnum">
                    {c.postCount.toLocaleString("ko-KR")}
                  </td>
                  <td>
                    <RowMenu
                      ariaLabel={`${c.name} 메뉴`}
                      items={[
                        {
                          label: "편집",
                          icon: <IconEdit />,
                          onSelect: () => openEdit(c),
                        },
                        {
                          label: "위로",
                          icon: <span aria-hidden>↑</span>,
                          onSelect: () => move(c.id, -1),
                        },
                        {
                          label: "아래로",
                          icon: <span aria-hidden>↓</span>,
                          onSelect: () => move(c.id, 1),
                        },
                        {
                          label: "삭제",
                          icon: <IconTrash />,
                          danger: true,
                          separated: true,
                          onSelect: () => openDelete(c),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </div>
      </main>

      {/* 추가/편집 모달 — 레이아웃 빌더를 담아 wide */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        wide
        title={editing ? "카테고리 편집" : "카테고리 추가"}
        footer={
          <>
            <button
              type="button"
              className="btn ghost"
              onClick={closeModal}
              disabled={saving}
            >
              취소
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => void save()}
              disabled={saving}
            >
              {saving ? "저장 중…" : "저장"}
            </button>
          </>
        }
      >
        <div className="field">
          <label className="label" htmlFor="cat-name">
            이름 <span className="req">*</span>
          </label>
          <input
            id="cat-name"
            className="input"
            placeholder="예: 자동차"
            value={form.name}
            onChange={(e) => onNameChange(e.target.value)}
          />
          {fieldErr.name && <p className={styles.err}>{fieldErr.name}</p>}
        </div>

        <div className="field">
          <label className="label" htmlFor="cat-slug">
            slug{" "}
            <span className="faint" style={{ fontWeight: 500 }}>
              (자동 생성, 편집 가능)
            </span>
          </label>
          <input
            id="cat-slug"
            className="input mono"
            style={{ fontSize: 13 }}
            placeholder="cars"
            value={form.slug}
            onChange={(e) =>
              setForm((f) => ({ ...f, slug: e.target.value, slugTouched: true }))
            }
          />
          {fieldErr.slug && <p className={styles.err}>{fieldErr.slug}</p>}
        </div>

        <div className="field">
          <label className="label">색상</label>
          <div className="flex gap-8" style={{ flexWrap: "wrap", alignItems: "center" }}>
            {COLOR_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                className="colorchip"
                aria-label={`색상 ${c}`}
                aria-pressed={form.color === c}
                onClick={() => setForm((f) => ({ ...f, color: c }))}
                style={{
                  width: 30,
                  height: 30,
                  background: c,
                  cursor: "pointer",
                  boxShadow:
                    form.color === c
                      ? "0 0 0 2px var(--accent)"
                      : undefined,
                }}
              />
            ))}
          </div>
          <input
            className="input mono"
            style={{ fontSize: 13, marginTop: 8 }}
            placeholder="oklch(0.6 0.13 250)"
            aria-label="색상 oklch 직접 입력"
            value={form.color}
            onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
          />
        </div>

        <div className="field">
          <label className="label" htmlFor="cat-sort">
            정렬 순서
          </label>
          <input
            id="cat-sort"
            className="input"
            type="number"
            style={{ width: 110 }}
            value={form.sortOrder}
            onChange={(e) =>
              setForm((f) => ({ ...f, sortOrder: e.target.value }))
            }
          />
        </div>

        <div className="field">
          <label className="label" htmlFor="cat-desc">
            설명
            <span className="count">
              {form.description.length}/{DESCRIPTION_MAX}
            </span>
          </label>
          <textarea
            id="cat-desc"
            className="input"
            rows={3}
            maxLength={DESCRIPTION_MAX}
            placeholder="카테고리 히어로에 노출되는 설명문(선택)"
            value={form.description}
            onChange={(e) =>
              setForm((f) => ({ ...f, description: e.target.value }))
            }
          />
          {fieldErr.description && (
            <p className={styles.err}>{fieldErr.description}</p>
          )}
        </div>

        <div className="field">
          <label className="label">서브탭 (큐레이션 태그)</label>
          {allTags.length === 0 ? (
            <p className="faint" style={{ fontSize: "12.5px", margin: 0 }}>
              선택할 태그가 없습니다.
            </p>
          ) : (
            <div className={styles.subtags}>
              {allTags.map((t) => {
                const on = form.subTags.includes(t.slug);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`${styles.subtagChip}${on ? ` ${styles.subtagOn}` : ""}`}
                    aria-pressed={on}
                    onClick={() => toggleSubTag(t.slug)}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="field">
          <label className="label">
            카테고리 레이아웃{" "}
            <span className="faint" style={{ fontWeight: 500 }}>
              (선택 — 비우면 기본 글 목록)
            </span>
          </label>
          <LayoutBuilder
            blocks={form.layout}
            onChange={(layout) => setForm((f) => ({ ...f, layout }))}
            categories={rows ?? []}
          />
        </div>
      </Modal>

      {/* 삭제 확인 / 연결 글 충돌 안내 */}
      <ConfirmDialog
        open={delTarget !== null}
        onClose={() => {
          if (!deleting) setDelTarget(null);
        }}
        onConfirm={() => {
          if (delConflict) {
            setDelTarget(null);
          } else {
            void performDelete();
          }
        }}
        title={
          delConflict ? "삭제할 수 없습니다" : "카테고리를 삭제할까요?"
        }
        message={
          delConflict
            ? "이 카테고리에 연결된 글이 있습니다. 글을 다른 카테고리로 이동한 뒤 다시 삭제해 주세요."
            : "이 작업은 되돌릴 수 없습니다. 연결된 글이 있으면 삭제할 수 없습니다."
        }
        confirmLabel={delConflict ? "확인" : "삭제"}
        cancelLabel={delConflict ? "닫기" : "취소"}
        danger={!delConflict}
        pending={deleting}
      />
    </AdminShell>
  );
}
