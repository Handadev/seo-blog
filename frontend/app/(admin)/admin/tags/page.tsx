/*
 * 관리자 태그 관리 (M7 — T7.7). screen-spec §5.8, 레퍼런스 admin/tags.html,
 * api-spec §5.5.
 *
 * 툴바(검색 q + 선택 병합) + 테이블(체크박스·태그명·slug·RowMenu 편집/삭제) +
 * 병합 Modal(소스 다중선택→타겟 select, "되돌릴 수 없음" 경고 → mergeTags, 응답
 * affectedPosts 토스트) + 추가/편집 Modal. 삭제 안내(글에서만 제거, 글 보존).
 *
 * "글 수"(postCount)는 admin 응답(AdminTagDto)이 제공한다(상태 무관 전체 연결 글 수) —
 * 테이블·병합 select 옵션에 표시한다.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminShell,
  Topbar,
  Table,
  Modal,
  ConfirmDialog,
  RowMenu,
  Select,
  EmptyState,
  Skeleton,
  useToast,
  IconPlus,
  IconSearch,
  IconTag,
  IconEdit,
  IconTrash,
  IconAlert,
} from "@/components/admin";
import {
  listTags,
  createTag,
  updateTag,
  deleteTag,
  mergeTags,
  type AdminTag,
  type TagWriteRequest,
} from "@/lib/admin/tags";
import { AdminApiError } from "@/lib/admin/client";
import { slugify } from "@/lib/admin/slug";
import styles from "./tags.module.css";

interface FormState {
  name: string;
  slug: string;
  slugTouched: boolean;
}

const EMPTY_FORM: FormState = { name: "", slug: "", slugTouched: false };

export default function AdminTagsPage() {
  const { toast } = useToast();

  const [rows, setRows] = useState<AdminTag[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");

  // 선택(병합용).
  const [selected, setSelected] = useState<Set<number>>(new Set());

  // 추가/편집 모달.
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminTag | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // 삭제 확인.
  const [delTarget, setDelTarget] = useState<AdminTag | null>(null);
  const [deleting, setDeleting] = useState(false);

  // 병합 모달.
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeTarget, setMergeTarget] = useState<number | null>(null);
  const [merging, setMerging] = useState(false);

  // 검색 디바운스.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  // 동시성: 마지막 요청만 반영.
  const reqSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++reqSeq.current;
    setLoadError(false);
    try {
      const data = await listTags(debouncedQ || undefined);
      if (seq !== reqSeq.current) return;
      setRows(data);
      // 검색으로 사라진 항목은 선택에서 제거.
      setSelected((cur) => {
        const ids = new Set(data.map((t) => t.id));
        const next = new Set<number>();
        for (const id of cur) if (ids.has(id)) next.add(id);
        return next;
      });
    } catch {
      if (seq !== reqSeq.current) return;
      setRows([]);
      setLoadError(true);
    }
  }, [debouncedQ]);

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

  const selectedTags = useMemo(
    () => (rows ?? []).filter((t) => selected.has(t.id)),
    [rows, selected],
  );

  // ── 추가/편집 ──
  const openAdd = useCallback(() => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErr({});
    setModalOpen(true);
  }, []);

  const openEdit = useCallback((t: AdminTag) => {
    setEditing(t);
    setForm({ name: t.name, slug: t.slug, slugTouched: true });
    setFieldErr({});
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    if (!saving) setModalOpen(false);
  }, [saving]);

  const onNameChange = useCallback((name: string) => {
    setForm((f) => ({
      ...f,
      name,
      slug: f.slugTouched ? f.slug : slugify(name),
    }));
  }, []);

  const save = useCallback(async () => {
    if (!form.name.trim()) {
      setFieldErr({ name: "태그명을 입력하세요." });
      return;
    }
    const body: TagWriteRequest = {
      name: form.name.trim(),
      slug: form.slug.trim() || null,
    };
    setSaving(true);
    setFieldErr({});
    try {
      if (editing) {
        await updateTag(editing.id, body);
        toast("태그를 수정했습니다");
      } else {
        await createTag(body);
        toast("태그를 추가했습니다");
      }
      setModalOpen(false);
      await load();
    } catch (e) {
      if (e instanceof AdminApiError) {
        if (e.code === "CONFLICT") {
          setFieldErr({ name: e.message || "이미 사용 중입니다." });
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
  const performDelete = useCallback(async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await deleteTag(delTarget.id);
      toast("태그를 삭제했습니다");
      setDelTarget(null);
      await load();
    } catch {
      toast("삭제에 실패했습니다", "err");
    } finally {
      setDeleting(false);
    }
  }, [delTarget, load, toast]);

  // ── 병합 ──
  const openMerge = useCallback(() => {
    if (selectedTags.length < 2) return;
    // 기본 타겟: 첫 선택 태그.
    setMergeTarget(selectedTags[0].id);
    setMergeOpen(true);
  }, [selectedTags]);

  const performMerge = useCallback(async () => {
    if (mergeTarget === null) return;
    const sourceTagIds = selectedTags
      .map((t) => t.id)
      .filter((id) => id !== mergeTarget);
    if (sourceTagIds.length === 0) {
      toast("대상과 다른 태그를 1개 이상 선택하세요", "err");
      return;
    }
    setMerging(true);
    try {
      const res = await mergeTags({ sourceTagIds, targetTagId: mergeTarget });
      toast(
        `${res.mergedCount}개 태그를 병합했습니다 (글 ${res.affectedPosts}건 영향)`,
      );
      setMergeOpen(false);
      setSelected(new Set());
      await load();
    } catch (e) {
      const msg =
        e instanceof AdminApiError ? e.message : "병합에 실패했습니다";
      toast(msg || "병합에 실패했습니다", "err");
    } finally {
      setMerging(false);
    }
  }, [mergeTarget, selectedTags, load, toast]);

  const targetTag = selectedTags.find((t) => t.id === mergeTarget) ?? null;

  const summary = rows
    ? `총 ${rows.length}개의 태그 · 여러 태그를 선택해 하나로 병합할 수 있습니다.`
    : "불러오는 중…";

  return (
    <AdminShell>
      <Topbar
        title="태그"
        actions={
          <button type="button" className="btn primary" onClick={openAdd}>
            <IconPlus />
            태그 추가
          </button>
        }
      />
      <main className="page-body narrow">
        <div className="page-h">
          <h1>태그</h1>
          <p>{summary}</p>
        </div>

        <div className="toolbar">
          <div className="search input-icon">
            <IconSearch />
            <input
              className="input"
              placeholder="태그 검색"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="태그 검색"
            />
          </div>
          <div className="spacer" />
          <button
            type="button"
            className="btn"
            disabled={selected.size < 2}
            onClick={openMerge}
          >
            선택 병합 {selected.size > 0 ? `(${selected.size})` : ""}
          </button>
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
              icon={<IconTag />}
              title={
                loadError
                  ? "목록을 불러오지 못했습니다"
                  : debouncedQ
                    ? "검색 결과가 없습니다"
                    : "아직 태그가 없습니다"
              }
              description={
                loadError
                  ? "잠시 후 다시 시도해주세요."
                  : debouncedQ
                    ? "다른 검색어를 입력해보세요."
                    : "첫 태그를 추가해보세요."
              }
              action={
                loadError ? (
                  <button type="button" className="btn" onClick={() => void load()}>
                    다시 시도
                  </button>
                ) : !debouncedQ ? (
                  <button type="button" className="btn primary" onClick={openAdd}>
                    <IconPlus />
                    태그 추가
                  </button>
                ) : undefined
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
                { key: "name", label: "태그명" },
                { key: "slug", label: "slug" },
                { key: "count", label: "글 수", numeric: true },
                { key: "menu", label: "" },
              ]}
            >
              {rows.map((t) => {
                const checked = selected.has(t.id);
                return (
                  <tr key={t.id}>
                    <td>
                      <span
                        className={`cbx${checked ? " on" : ""}`}
                        role="checkbox"
                        aria-checked={checked}
                        tabIndex={0}
                        aria-label={`${t.name} 선택`}
                        onClick={() => toggleRow(t.id)}
                        onKeyDown={(e) => {
                          if (e.key === " " || e.key === "Enter") {
                            e.preventDefault();
                            toggleRow(t.id);
                          }
                        }}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                          <path d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>#{t.name}</td>
                    <td className="mono faint" style={{ fontSize: "12.5px" }}>
                      {t.slug}
                    </td>
                    <td className="num-col tnum">
                      {t.postCount.toLocaleString("ko-KR")}
                    </td>
                    <td>
                      <RowMenu
                        ariaLabel={`${t.name} 메뉴`}
                        items={[
                          {
                            label: "편집",
                            icon: <IconEdit />,
                            onSelect: () => openEdit(t),
                          },
                          {
                            label: "삭제",
                            icon: <IconTrash />,
                            danger: true,
                            separated: true,
                            onSelect: () => setDelTarget(t),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </Table>
          )}
        </div>
      </main>

      {/* 병합 모달 */}
      <Modal
        open={mergeOpen}
        onClose={() => {
          if (!merging) setMergeOpen(false);
        }}
        title="태그 병합"
        footer={
          <>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setMergeOpen(false)}
              disabled={merging}
            >
              취소
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => void performMerge()}
              disabled={merging}
            >
              {merging ? "병합 중…" : "병합"}
            </button>
          </>
        }
      >
        <p className="muted" style={{ margin: "0 0 14px", fontSize: "13.5px" }}>
          선택한 {selectedTags.length}개의 태그를 하나로 합칩니다. 합쳐지는 태그의 글은
          모두 대상 태그로 이동합니다.
        </p>
        <div
          className="flex items-center gap-8"
          style={{ marginBottom: 14, flexWrap: "wrap" }}
        >
          {selectedTags.map((t, i) => (
            <span key={t.id} className="flex items-center gap-8">
              {i > 0 && <span className="faint">＋</span>}
              <span className="tag-pill">#{t.name}</span>
            </span>
          ))}
        </div>
        <div className="field">
          <label className="label" htmlFor="merge-target">
            병합 대상 (남길 태그)
          </label>
          <Select
            id="merge-target"
            value={mergeTarget !== null ? String(mergeTarget) : ""}
            onChange={(e) => setMergeTarget(Number(e.target.value))}
            options={selectedTags.map((t) => ({
              value: String(t.id),
              label: `#${t.name} (${t.slug}) · ${t.postCount.toLocaleString("ko-KR")}개`,
            }))}
          />
        </div>
        <div className="alert warn">
          <IconAlert />
          병합 후 대상을 제외한 {Math.max(selectedTags.length - 1, 0)}개 태그
          {targetTag ? `(대상: #${targetTag.name})` : ""}는 삭제됩니다. 되돌릴 수 없습니다.
        </div>
      </Modal>

      {/* 추가/편집 모달 */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "태그 편집" : "태그 추가"}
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
          <label className="label" htmlFor="tag-name">
            태그명 <span className="req">*</span>
          </label>
          <input
            id="tag-name"
            className="input"
            placeholder="예: 하이브리드"
            value={form.name}
            onChange={(e) => onNameChange(e.target.value)}
          />
          {fieldErr.name && <p className={styles.err}>{fieldErr.name}</p>}
        </div>
        <div className="field">
          <label className="label" htmlFor="tag-slug">
            slug{" "}
            <span className="faint" style={{ fontWeight: 500 }}>
              (자동 생성, 편집 가능)
            </span>
          </label>
          <input
            id="tag-slug"
            className="input mono"
            style={{ fontSize: 13 }}
            placeholder="hybrid"
            value={form.slug}
            onChange={(e) =>
              setForm((f) => ({ ...f, slug: e.target.value, slugTouched: true }))
            }
          />
          {fieldErr.slug && <p className={styles.err}>{fieldErr.slug}</p>}
        </div>
      </Modal>

      {/* 삭제 확인 */}
      <ConfirmDialog
        open={delTarget !== null}
        onClose={() => {
          if (!deleting) setDelTarget(null);
        }}
        onConfirm={() => void performDelete()}
        title="태그를 삭제할까요?"
        message="글에서 이 태그가 제거됩니다. 글 자체는 삭제되지 않습니다."
        confirmLabel="삭제"
        danger
        pending={deleting}
      />
    </AdminShell>
  );
}
