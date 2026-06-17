/*
 * 관리자 커스텀 페이지 관리 (M20.3 — 하이브리드 CMS). 권한 EDITOR↑.
 *
 * 목록(제목·slug·발행 상태·수정시각·RowMenu) + 추가/편집 Modal(제목·slug 자동생성·본문 BodyEditor·
 * 발행 토글) + 삭제 ConfirmDialog. 본문 살균은 백엔드(공개 /p/{slug} 라우트가 ProseBody 2차 살균).
 *
 * BodyEditor 는 글 에디터와 동일 컴포넌트를 재사용한다(미디어 라이브러리 내장 — onMediaController
 * 옵셔널이라 사이드 패널 없이도 동작). 페이지는 slug 로 /p/{slug} 에 공개된다.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AdminShell,
  Topbar,
  Table,
  Modal,
  ConfirmDialog,
  RowMenu,
  EmptyState,
  Skeleton,
  StatusBadge,
  useToast,
  IconPlus,
  IconFile,
  IconEdit,
  IconTrash,
  IconExternal,
} from "@/components/admin";
import { AdminApiError } from "@/lib/admin/client";
import {
  listPages,
  getPage,
  createPage,
  updatePage,
  deletePage,
  type AdminPageSummary,
  type PageWriteRequest,
} from "@/lib/admin/pages";
import { slugify } from "@/lib/admin/slug";
import { BodyEditor } from "@/components/admin/editor/BodyEditor";

/** 필드 검증 에러 텍스트 스타일(categories.module .err 와 동형 — 전용 모듈 없이 인라인). */
const ERR_STYLE: React.CSSProperties = {
  margin: "6px 0 0",
  fontSize: 12,
  fontWeight: 600,
  color: "var(--danger)",
};

interface FormState {
  slug: string;
  slugTouched: boolean;
  title: string;
  body: string;
  published: boolean;
  /** M21.2 — 편집 대상이 시스템(법적/소개) 페이지면 slug 입력을 잠근다. 추가는 항상 false. */
  system: boolean;
}

const EMPTY_FORM: FormState = {
  slug: "",
  slugTouched: false,
  title: "",
  body: "",
  published: false,
  system: false,
};

/**
 * 본문에 쓸 수 있는 치환 토큰(M21.2 — 백엔드 PageTokenResolver). 발행 시 사이트 설정값으로
 * 자동 치환된다(미설정 토큰은 빈 문자열). 순서·키는 PageTokenResolver 와 일치.
 */
const SETTING_TOKENS: { token: string; label: string }[] = [
  { token: "{{siteName}}", label: "사이트명" },
  { token: "{{companyName}}", label: "회사명" },
  { token: "{{ceo}}", label: "대표자" },
  { token: "{{bizRegNo}}", label: "사업자등록번호" },
  { token: "{{email}}", label: "이메일" },
  { token: "{{phone}}", label: "전화번호" },
  { token: "{{address}}", label: "주소" },
  { token: "{{privacyOfficer}}", label: "개인정보보호책임자" },
  { token: "{{mailOrderNo}}", label: "통신판매업신고번호" },
];

export default function AdminPagesPage() {
  const { toast } = useToast();

  const [rows, setRows] = useState<AdminPageSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  // 모달(추가/편집) — editingId=null 이면 추가.
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [loadingBody, setLoadingBody] = useState(false);
  const [saving, setSaving] = useState(false);

  // 삭제 확인.
  const [delTarget, setDelTarget] = useState<AdminPageSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      setRows(await listPages());
    } catch {
      setRows([]);
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── 모달 열기 ──
  const openAdd = useCallback(() => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFieldErr({});
    setModalOpen(true);
  }, []);

  const openEdit = useCallback(
    async (p: AdminPageSummary) => {
      setEditingId(p.id);
      setForm({
        slug: p.slug,
        slugTouched: true,
        title: p.title,
        body: "",
        published: p.published,
        system: p.system,
      });
      setFieldErr({});
      setModalOpen(true);
      // 본문은 상세 조회로 로드(목록 경량화).
      setLoadingBody(true);
      try {
        const detail = await getPage(p.id);
        setForm((f) => (f.slug === detail.slug ? { ...f, body: detail.body } : f));
      } catch {
        toast("본문을 불러오지 못했습니다", "err");
      } finally {
        setLoadingBody(false);
      }
    },
    [toast],
  );

  const closeModal = useCallback(() => {
    if (!saving) setModalOpen(false);
  }, [saving]);

  const onTitleChange = useCallback((title: string) => {
    setForm((f) => ({
      ...f,
      title,
      slug: f.slugTouched ? f.slug : slugify(title),
    }));
  }, []);

  // BodyEditor onChange — 재생성 없이 최신 본문만 갱신.
  const onBodyChange = useCallback((html: string) => {
    setForm((f) => ({ ...f, body: html }));
  }, []);

  // ── 저장 ──
  const save = useCallback(async () => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = "제목을 입력하세요.";
    if (!form.slug.trim()) errs.slug = "slug 를 입력하세요.";
    if (Object.keys(errs).length > 0) {
      setFieldErr(errs);
      return;
    }

    const body: PageWriteRequest = {
      slug: form.slug.trim(),
      title: form.title.trim(),
      body: form.body,
      published: form.published,
    };

    setSaving(true);
    setFieldErr({});
    try {
      if (editingId !== null) {
        await updatePage(editingId, body);
        toast("페이지를 수정했습니다");
      } else {
        await createPage(body);
        toast("페이지를 추가했습니다");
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
  }, [form, editingId, load, toast]);

  // ── 삭제 ──
  const performDelete = useCallback(async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await deletePage(delTarget.id);
      toast("페이지를 삭제했습니다");
      setDelTarget(null);
      await load();
    } catch {
      toast("삭제에 실패했습니다", "err");
    } finally {
      setDeleting(false);
    }
  }, [delTarget, load, toast]);

  const summary = rows ? `총 ${rows.length}개의 페이지` : "불러오는 중…";

  return (
    <AdminShell>
      <Topbar
        title="페이지"
        actions={
          <button type="button" className="btn primary" onClick={openAdd}>
            <IconPlus />
            페이지 추가
          </button>
        }
      />
      <main className="page-body narrow">
        <div className="page-h">
          <h1>페이지</h1>
          <p>
            {summary} · 발행한 페이지는 <code>/p/&#123;slug&#125;</code> 로
            공개되며 푸터 메뉴에 링크할 수 있습니다.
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
              icon={<IconFile />}
              title={
                loadError ? "목록을 불러오지 못했습니다" : "아직 페이지가 없습니다"
              }
              description={
                loadError
                  ? "잠시 후 다시 시도해주세요."
                  : "첫 페이지를 추가해보세요."
              }
              action={
                loadError ? (
                  <button type="button" className="btn" onClick={() => void load()}>
                    다시 시도
                  </button>
                ) : (
                  <button type="button" className="btn primary" onClick={openAdd}>
                    <IconPlus />
                    페이지 추가
                  </button>
                )
              }
            />
          ) : (
            <Table
              columns={[
                { key: "title", label: "제목" },
                { key: "slug", label: "slug" },
                { key: "status", label: "상태" },
                { key: "menu", label: "" },
              ]}
            >
              {rows.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>
                    <span
                      style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
                    >
                      {p.title}
                      {p.system && (
                        <span
                          className="badge layout"
                          title="법적/소개 시스템 페이지 — slug 변경·삭제 불가(본문·제목·발행만 편집)"
                        >
                          시스템
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="mono faint" style={{ fontSize: "12.5px" }}>
                    {/* M21.2 — 시스템 페이지는 고정 라우트(/about 등), 일반은 /p/{slug}. */}
                    {p.system ? `/${p.slug}` : `/p/${p.slug}`}
                  </td>
                  <td>
                    <StatusBadge status={p.published ? "PUBLISHED" : "DRAFT"} />
                  </td>
                  <td>
                    <RowMenu
                      ariaLabel={`${p.title} 메뉴`}
                      items={[
                        {
                          label: "편집",
                          icon: <IconEdit />,
                          onSelect: () => void openEdit(p),
                        },
                        ...(p.published
                          ? [
                              {
                                label: "공개 페이지 열기",
                                icon: <IconExternal />,
                                onSelect: () =>
                                  window.open(
                                    // M21.2 — 시스템 페이지는 고정 라우트(/about 등), 일반은 /p/{slug}.
                                    p.system
                                      ? `/${encodeURIComponent(p.slug)}`
                                      : `/p/${encodeURIComponent(p.slug)}`,
                                    "_blank",
                                    "noopener",
                                  ),
                              },
                            ]
                          : []),
                        // M21.2 — 시스템 페이지는 삭제 불가(백엔드 가드). 삭제 항목 자체를 노출하지 않는다.
                        ...(p.system
                          ? []
                          : [
                              {
                                label: "삭제",
                                icon: <IconTrash />,
                                danger: true,
                                separated: true,
                                onSelect: () => setDelTarget(p),
                              },
                            ]),
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </div>
      </main>

      {/* 추가/편집 모달 */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingId !== null ? "페이지 편집" : "페이지 추가"}
        wide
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
          <label className="label" htmlFor="page-title">
            제목 <span className="req">*</span>
          </label>
          <input
            id="page-title"
            className="input"
            placeholder="예: 광고 문의"
            value={form.title}
            onChange={(e) => onTitleChange(e.target.value)}
          />
          {fieldErr.title && <p style={ERR_STYLE}>{fieldErr.title}</p>}
        </div>

        <div className="field">
          <label className="label" htmlFor="page-slug">
            slug{" "}
            <span className="faint" style={{ fontWeight: 500 }}>
              {form.system
                ? "(시스템 페이지 — 변경 불가) · 고정 경로 /" + form.slug
                : `(자동 생성, 편집 가능) · 공개 경로 /p/${form.slug || "…"}`}
            </span>
          </label>
          <input
            id="page-slug"
            className="input mono"
            style={{ fontSize: 13 }}
            placeholder="ad-inquiry"
            value={form.slug}
            disabled={form.system}
            onChange={(e) =>
              setForm((f) => ({ ...f, slug: e.target.value, slugTouched: true }))
            }
          />
          {fieldErr.slug && <p style={ERR_STYLE}>{fieldErr.slug}</p>}
        </div>

        <div className="field">
          <label className="label">본문</label>
          {loadingBody ? (
            <Skeleton height={200} />
          ) : (
            <BodyEditor value={form.body} onChange={onBodyChange} />
          )}
          {/* 치환 토큰 안내(M21.2) — 본문에 넣으면 발행 시 사이트 설정값으로 자동 치환. 클릭=복사. */}
          <details style={{ marginTop: 10 }}>
            <summary
              style={{ cursor: "pointer", fontSize: 12.5, color: "var(--text-muted)" }}
            >
              본문에 쓸 수 있는 값 ({"{{토큰}}"}) — 클릭하면 복사
            </summary>
            <p className="hint" style={{ margin: "8px 0 10px" }}>
              아래 토큰을 본문에 넣으면 발행 시 <b>사이트 설정값</b>으로 자동 치환됩니다
              (설정 미입력 시 빈 값). 값은 설정 &gt; 사업자 정보·브랜드에서 관리합니다.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {SETTING_TOKENS.map((t) => (
                <button
                  key={t.token}
                  type="button"
                  title={`${t.token} → ${t.label} (클릭하면 복사)`}
                  onClick={() => {
                    void navigator.clipboard?.writeText(t.token);
                    toast(`${t.token} 복사됨`);
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 9px",
                    border: "1px solid var(--border)",
                    borderRadius: 7,
                    background: "var(--surface-2)",
                    cursor: "pointer",
                    fontSize: 12.5,
                  }}
                >
                  <code style={{ color: "var(--accent-strong)" }}>{t.token}</code>
                  <span style={{ color: "var(--text-muted)" }}>{t.label}</span>
                </button>
              ))}
            </div>
          </details>
        </div>

        <div className="field">
          <label className="label" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) =>
                setForm((f) => ({ ...f, published: e.target.checked }))
              }
            />
            발행 (체크 시 /p/{form.slug || "…"} 에 공개)
          </label>
        </div>
      </Modal>

      {/* 삭제 확인 */}
      <ConfirmDialog
        open={delTarget !== null}
        onClose={() => {
          if (!deleting) setDelTarget(null);
        }}
        onConfirm={() => void performDelete()}
        title="페이지를 삭제할까요?"
        message="이 작업은 되돌릴 수 없습니다. 푸터 메뉴가 이 페이지를 링크 중이면 링크가 깨질 수 있습니다."
        confirmLabel="삭제"
        cancelLabel="취소"
        danger
        pending={deleting}
      />
    </AdminShell>
  );
}
