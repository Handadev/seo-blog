/*
 * 관리자 푸터 메뉴 관리 (M20.3 — 하이브리드 CMS). 권한 EDITOR↑.
 *
 * 푸터 대분류 그룹(제목 + 드래그 정렬) → 그룹별 링크(label·타깃 + 드래그 정렬) 관리.
 * 그룹/링크 추가·편집 Modal, 삭제 ConfirmDialog. 공개 푸터(SiteFooter)는 GET /api/footer 로
 * 이 구조를 [{title,links:[{label,href}]}] 평탄화해 소비한다(DB 비면 하드코딩 폴백).
 *
 * 백엔드 계약: 그룹 DTO 에 links 미포함 → 링크는 listFooterLinks 로 별도 조회 후 groupId 로 묶는다.
 * 링크 타깃은 내부 페이지(pageSlug) | 외부 URL(externalHref) 중 정확히 하나(모달 토글로 입력).
 * 법적 페이지 링크(이용약관/개인정보 등)는 코드(하단 바)에 유지 — 여기 DB 그룹과 공존한다.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminShell,
  Topbar,
  Modal,
  ConfirmDialog,
  RowMenu,
  EmptyState,
  Skeleton,
  Segment,
  useToast,
  IconPlus,
  IconLayout,
  IconEdit,
  IconTrash,
} from "@/components/admin";
import { AdminApiError } from "@/lib/admin/client";
import {
  listFooterGroups,
  listFooterLinks,
  createFooterGroup,
  updateFooterGroup,
  deleteFooterGroup,
  reorderFooterGroups,
  createFooterLink,
  updateFooterLink,
  deleteFooterLink,
  reorderFooterLinks,
  type AdminFooterGroup,
  type AdminFooterLink,
  type FooterLinkWriteRequest,
} from "@/lib/admin/footer";

/** 필드 검증 에러 텍스트 스타일(categories.module .err 와 동형 — 전용 모듈 없이 인라인). */
const ERR_STYLE: React.CSSProperties = {
  margin: "6px 0 0",
  fontSize: 12,
  fontWeight: 600,
  color: "var(--danger)",
};

type DelTarget =
  | { kind: "group"; group: AdminFooterGroup }
  | { kind: "link"; link: AdminFooterLink };

/** 링크 타깃 입력 모드 — 내부 페이지(/p/{slug}) 또는 외부 URL. */
type LinkMode = "internal" | "external";

export default function AdminFooterPage() {
  const { toast } = useToast();

  const [groups, setGroups] = useState<AdminFooterGroup[] | null>(null);
  // groupId → 링크 목록(sortOrder 정렬). 그룹과 별도 조회 후 클라이언트에서 묶는다.
  const [linksByGroup, setLinksByGroup] = useState<
    Record<number, AdminFooterLink[]>
  >({});
  const [loadError, setLoadError] = useState(false);

  // 그룹 모달.
  const [groupModal, setGroupModal] = useState(false);
  const [groupEditing, setGroupEditing] = useState<AdminFooterGroup | null>(null);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupErr, setGroupErr] = useState<string | null>(null);

  // 링크 모달 — 어떤 그룹에 추가/편집 중인지 추적.
  const [linkModal, setLinkModal] = useState(false);
  const [linkGroupId, setLinkGroupId] = useState<number | null>(null);
  const [linkEditing, setLinkEditing] = useState<AdminFooterLink | null>(null);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkMode, setLinkMode] = useState<LinkMode>("internal");
  const [linkTarget, setLinkTarget] = useState(""); // pageSlug 또는 외부 URL.
  const [linkErr, setLinkErr] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);

  // 삭제 확인(그룹 또는 링크).
  const [delTarget, setDelTarget] = useState<DelTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  // 드래그 정렬.
  const dragGroupId = useRef<number | null>(null);
  const dragLinkId = useRef<number | null>(null);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      // 그룹 + 전체 링크 병렬 조회 후 groupId 로 묶는다.
      const [g, allLinks] = await Promise.all([
        listFooterGroups(),
        listFooterLinks(),
      ]);
      const byGroup: Record<number, AdminFooterLink[]> = {};
      for (const l of allLinks) {
        (byGroup[l.groupId] ??= []).push(l);
      }
      setGroups(g);
      setLinksByGroup(byGroup);
    } catch {
      setGroups([]);
      setLinksByGroup({});
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── 그룹 모달 ──
  const openAddGroup = useCallback(() => {
    setGroupEditing(null);
    setGroupTitle("");
    setGroupErr(null);
    setGroupModal(true);
  }, []);

  const openEditGroup = useCallback((g: AdminFooterGroup) => {
    setGroupEditing(g);
    setGroupTitle(g.title);
    setGroupErr(null);
    setGroupModal(true);
  }, []);

  const saveGroup = useCallback(async () => {
    if (!groupTitle.trim()) {
      setGroupErr("제목을 입력하세요.");
      return;
    }
    setSaving(true);
    setGroupErr(null);
    try {
      if (groupEditing) {
        await updateFooterGroup(groupEditing.id, { title: groupTitle.trim() });
        toast("그룹을 수정했습니다");
      } else {
        await createFooterGroup({ title: groupTitle.trim() });
        toast("그룹을 추가했습니다");
      }
      setGroupModal(false);
      await load();
    } catch (e) {
      const msg = e instanceof AdminApiError ? e.message : "";
      toast(msg || "저장에 실패했습니다", "err");
    } finally {
      setSaving(false);
    }
  }, [groupTitle, groupEditing, load, toast]);

  // ── 링크 모달 ──
  const openAddLink = useCallback((groupId: number) => {
    setLinkGroupId(groupId);
    setLinkEditing(null);
    setLinkLabel("");
    setLinkMode("internal");
    setLinkTarget("");
    setLinkErr({});
    setLinkModal(true);
  }, []);

  const openEditLink = useCallback((l: AdminFooterLink) => {
    setLinkGroupId(l.groupId);
    setLinkEditing(l);
    setLinkLabel(l.label);
    // externalHref 가 있으면 외부, 아니면 내부(pageSlug).
    if (l.externalHref) {
      setLinkMode("external");
      setLinkTarget(l.externalHref);
    } else {
      setLinkMode("internal");
      setLinkTarget(l.pageSlug ?? "");
    }
    setLinkErr({});
    setLinkModal(true);
  }, []);

  const saveLink = useCallback(async () => {
    const errs: Record<string, string> = {};
    if (!linkLabel.trim()) errs.label = "표시 텍스트를 입력하세요.";
    if (!linkTarget.trim()) {
      errs.target =
        linkMode === "internal"
          ? "페이지 slug 를 입력하세요."
          : "외부 URL 을 입력하세요.";
    }
    if (Object.keys(errs).length > 0) {
      setLinkErr(errs);
      return;
    }
    if (linkGroupId === null) return;

    // 타깃은 정확히 하나(pageSlug | externalHref) — 다른 쪽은 명시적 null.
    const target = linkTarget.trim();
    const body: FooterLinkWriteRequest = {
      groupId: linkGroupId,
      label: linkLabel.trim(),
      pageSlug: linkMode === "internal" ? target.replace(/^\/p\//, "") : null,
      externalHref: linkMode === "external" ? target : null,
    };

    setSaving(true);
    setLinkErr({});
    try {
      if (linkEditing) {
        await updateFooterLink(linkEditing.id, body);
        toast("링크를 수정했습니다");
      } else {
        await createFooterLink(body);
        toast("링크를 추가했습니다");
      }
      setLinkModal(false);
      await load();
    } catch (e) {
      if (e instanceof AdminApiError) {
        if (e.fields) {
          setLinkErr(e.fields);
        } else if (e.status === 422) {
          setLinkErr({ target: "내부 페이지 또는 외부 URL 중 하나만 입력하세요." });
        } else if (e.status === 404) {
          toast("대상 그룹을 찾을 수 없습니다", "err");
        } else {
          toast(e.message || "저장에 실패했습니다", "err");
        }
      } else {
        toast("저장에 실패했습니다", "err");
      }
    } finally {
      setSaving(false);
    }
  }, [linkLabel, linkTarget, linkMode, linkGroupId, linkEditing, load, toast]);

  // ── 삭제 ──
  const performDelete = useCallback(async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      if (delTarget.kind === "group") {
        await deleteFooterGroup(delTarget.group.id);
        toast("그룹을 삭제했습니다");
      } else {
        await deleteFooterLink(delTarget.link.id);
        toast("링크를 삭제했습니다");
      }
      setDelTarget(null);
      await load();
    } catch {
      toast("삭제에 실패했습니다", "err");
    } finally {
      setDeleting(false);
    }
  }, [delTarget, load, toast]);

  // ── 그룹 재정렬 ──
  const reorderGroupsTo = useCallback(
    async (ordered: AdminFooterGroup[]) => {
      const snapshot = groups;
      setReordering(true);
      setGroups(ordered); // 낙관적.
      try {
        setGroups(await reorderFooterGroups(ordered.map((g) => g.id)));
      } catch {
        toast("순서 변경에 실패했습니다", "err");
        setGroups(snapshot);
      } finally {
        setReordering(false);
      }
    },
    [groups, toast],
  );

  const onGroupDrop = useCallback(
    (targetId: number) => {
      if (!groups || dragGroupId.current === null || dragGroupId.current === targetId) {
        dragGroupId.current = null;
        return;
      }
      const from = groups.findIndex((g) => g.id === dragGroupId.current);
      const to = groups.findIndex((g) => g.id === targetId);
      dragGroupId.current = null;
      if (from < 0 || to < 0) return;
      const next = [...groups];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      void reorderGroupsTo(next);
    },
    [groups, reorderGroupsTo],
  );

  // ── 링크 재정렬(그룹 내) ──
  const reorderLinksTo = useCallback(
    async (groupId: number, ordered: AdminFooterLink[]) => {
      const snapshot = linksByGroup;
      setReordering(true);
      setLinksByGroup((prev) => ({ ...prev, [groupId]: ordered })); // 낙관적.
      try {
        const updated = await reorderFooterLinks(ordered.map((l) => l.id));
        // 응답(재정렬 대상 링크들)에서 이 그룹 링크만 추려 교체 — 정합 유지.
        const refreshed = updated.filter((l) => l.groupId === groupId);
        setLinksByGroup((prev) => ({
          ...prev,
          [groupId]: refreshed.length > 0 ? refreshed : ordered,
        }));
      } catch {
        toast("순서 변경에 실패했습니다", "err");
        setLinksByGroup(snapshot);
      } finally {
        setReordering(false);
      }
    },
    [linksByGroup, toast],
  );

  const onLinkDrop = useCallback(
    (groupId: number, links: AdminFooterLink[], targetId: number) => {
      if (dragLinkId.current === null || dragLinkId.current === targetId) {
        dragLinkId.current = null;
        return;
      }
      const from = links.findIndex((l) => l.id === dragLinkId.current);
      const to = links.findIndex((l) => l.id === targetId);
      dragLinkId.current = null;
      if (from < 0 || to < 0) return;
      const next = [...links];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      void reorderLinksTo(groupId, next);
    },
    [reorderLinksTo],
  );

  /** 링크의 공개 href 미리보기(내부면 /p/{slug}, 외부면 그대로). */
  const hrefPreview = (l: AdminFooterLink): string =>
    l.externalHref ?? (l.pageSlug ? `/p/${l.pageSlug}` : "—");

  return (
    <AdminShell>
      <Topbar
        title="푸터 메뉴"
        actions={
          <button type="button" className="btn primary" onClick={openAddGroup}>
            <IconPlus />
            그룹 추가
          </button>
        }
      />
      <main className="page-body narrow">
        <div className="page-h">
          <h1>푸터 메뉴</h1>
          <p>
            대분류 그룹과 링크를 추가하고 드래그로 순서를 바꿉니다. 링크는 내부
            페이지(<code>/p/&#123;slug&#125;</code>) 또는 외부 URL 중 하나를 가리킵니다.
            그룹이 하나도 없으면 공개 푸터는 기본 메뉴로 표시됩니다.
          </p>
        </div>

        {groups === null ? (
          <div className="card card-pad">
            <Skeleton height={20} style={{ marginBottom: 14 }} />
            <Skeleton height={20} />
          </div>
        ) : groups.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<IconLayout />}
              title={
                loadError ? "목록을 불러오지 못했습니다" : "아직 푸터 그룹이 없습니다"
              }
              description={
                loadError
                  ? "잠시 후 다시 시도해주세요."
                  : "그룹을 추가하면 공개 푸터가 DB 메뉴로 전환됩니다."
              }
              action={
                loadError ? (
                  <button type="button" className="btn" onClick={() => void load()}>
                    다시 시도
                  </button>
                ) : (
                  <button type="button" className="btn primary" onClick={openAddGroup}>
                    <IconPlus />
                    그룹 추가
                  </button>
                )
              }
            />
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {groups.map((g) => {
              const links = linksByGroup[g.id] ?? [];
              return (
                <section
                  key={g.id}
                  className="card"
                  draggable={!reordering}
                  onDragStart={() => {
                    dragGroupId.current = g.id;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => onGroupDrop(g.id)}
                >
                  <div
                    className="card-pad"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    <span
                      className="drag-handle"
                      aria-label="드래그하여 그룹 순서 변경"
                      title="드래그하여 그룹 순서 변경"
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
                    <h2 style={{ flex: 1, margin: 0, fontSize: 16 }}>{g.title}</h2>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => openAddLink(g.id)}
                    >
                      <IconPlus />
                      링크
                    </button>
                    <RowMenu
                      ariaLabel={`${g.title} 그룹 메뉴`}
                      items={[
                        {
                          label: "그룹 편집",
                          icon: <IconEdit />,
                          onSelect: () => openEditGroup(g),
                        },
                        {
                          label: "그룹 삭제",
                          icon: <IconTrash />,
                          danger: true,
                          separated: true,
                          onSelect: () =>
                            setDelTarget({ kind: "group", group: g }),
                        },
                      ]}
                    />
                  </div>

                  {links.length === 0 ? (
                    <p
                      className="faint"
                      style={{ padding: "14px 20px", margin: 0, fontSize: 13 }}
                    >
                      링크가 없습니다. “링크” 버튼으로 추가하세요.
                    </p>
                  ) : (
                    <ul style={{ listStyle: "none", margin: 0, padding: "6px 0" }}>
                      {links.map((l) => (
                        <li
                          key={l.id}
                          draggable={!reordering}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            dragLinkId.current = l.id;
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDrop={(e) => {
                            e.stopPropagation();
                            onLinkDrop(g.id, links, l.id);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 20px",
                          }}
                        >
                          <span
                            className="drag-handle"
                            aria-label="드래그하여 링크 순서 변경"
                            title="드래그하여 링크 순서 변경"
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
                          <span style={{ fontWeight: 600 }}>{l.label}</span>
                          <span
                            className="mono faint"
                            style={{ flex: 1, fontSize: "12.5px" }}
                          >
                            {hrefPreview(l)}
                          </span>
                          <RowMenu
                            ariaLabel={`${l.label} 링크 메뉴`}
                            items={[
                              {
                                label: "링크 편집",
                                icon: <IconEdit />,
                                onSelect: () => openEditLink(l),
                              },
                              {
                                label: "링크 삭제",
                                icon: <IconTrash />,
                                danger: true,
                                separated: true,
                                onSelect: () =>
                                  setDelTarget({ kind: "link", link: l }),
                              },
                            ]}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* 그룹 추가/편집 모달 */}
      <Modal
        open={groupModal}
        onClose={() => {
          if (!saving) setGroupModal(false);
        }}
        title={groupEditing ? "그룹 편집" : "그룹 추가"}
        footer={
          <>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setGroupModal(false)}
              disabled={saving}
            >
              취소
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => void saveGroup()}
              disabled={saving}
            >
              {saving ? "저장 중…" : "저장"}
            </button>
          </>
        }
      >
        <div className="field">
          <label className="label" htmlFor="footer-group-title">
            그룹 제목 <span className="req">*</span>
          </label>
          <input
            id="footer-group-title"
            className="input"
            placeholder="예: 콘텐츠"
            value={groupTitle}
            onChange={(e) => setGroupTitle(e.target.value)}
          />
          {groupErr && <p style={ERR_STYLE}>{groupErr}</p>}
        </div>
      </Modal>

      {/* 링크 추가/편집 모달 */}
      <Modal
        open={linkModal}
        onClose={() => {
          if (!saving) setLinkModal(false);
        }}
        title={linkEditing ? "링크 편집" : "링크 추가"}
        footer={
          <>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setLinkModal(false)}
              disabled={saving}
            >
              취소
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => void saveLink()}
              disabled={saving}
            >
              {saving ? "저장 중…" : "저장"}
            </button>
          </>
        }
      >
        <div className="field">
          <label className="label" htmlFor="footer-link-label">
            표시 텍스트 <span className="req">*</span>
          </label>
          <input
            id="footer-link-label"
            className="input"
            placeholder="예: 사이트 소개"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
          />
          {linkErr.label && <p style={ERR_STYLE}>{linkErr.label}</p>}
        </div>

        <div className="field">
          <label className="label">링크 종류</label>
          <Segment<LinkMode>
            options={[
              { value: "internal", label: "내부 페이지" },
              { value: "external", label: "외부 URL" },
            ]}
            value={linkMode}
            onChange={(v) => {
              setLinkMode(v);
              setLinkTarget("");
              setLinkErr({});
            }}
          />
        </div>

        <div className="field">
          <label className="label" htmlFor="footer-link-target">
            {linkMode === "internal" ? "페이지 slug" : "외부 URL"}{" "}
            <span className="req">*</span>
          </label>
          <input
            id="footer-link-target"
            className="input mono"
            style={{ fontSize: 13 }}
            placeholder={
              linkMode === "internal" ? "about (또는 /p/about)" : "https://example.com"
            }
            value={linkTarget}
            onChange={(e) => setLinkTarget(e.target.value)}
          />
          <p className="faint" style={{ margin: "6px 0 0", fontSize: 12 }}>
            {linkMode === "internal"
              ? "페이지 관리에서 만든 slug. 공개 경로는 /p/{slug} 입니다."
              : "전체 URL(https://…)을 입력하세요. 새 탭으로 열립니다."}
          </p>
          {linkErr.target && <p style={ERR_STYLE}>{linkErr.target}</p>}
        </div>
      </Modal>

      {/* 삭제 확인 */}
      <ConfirmDialog
        open={delTarget !== null}
        onClose={() => {
          if (!deleting) setDelTarget(null);
        }}
        onConfirm={() => void performDelete()}
        title={
          delTarget?.kind === "group" ? "그룹을 삭제할까요?" : "링크를 삭제할까요?"
        }
        message={
          delTarget?.kind === "group"
            ? "그룹에 속한 모든 링크도 함께 삭제됩니다. 되돌릴 수 없습니다."
            : "이 작업은 되돌릴 수 없습니다."
        }
        confirmLabel="삭제"
        cancelLabel="취소"
        danger
        pending={deleting}
      />
    </AdminShell>
  );
}
