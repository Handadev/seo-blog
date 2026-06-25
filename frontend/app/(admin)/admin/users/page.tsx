/*
 * 관리자 계정 관리 (M7 — T7.8). screen-spec §5.9, 레퍼런스 admin/accounts.html,
 * api-spec §5.3. 권한 SUPER_ADMIN("관리" 그룹 — Sidebar 게이트).
 *
 * 테이블: 아바타 · 아이디 · 표시명 · RoleBadge · OTP 상태(등록/미등록 배지 + 재설정) ·
 *   최근 로그인 · RowMenu(편집/OTP 재설정/삭제).
 * 추가/편집: UserModal(3섹션). 삭제: ConfirmDialog — 작성 글 있으면 백엔드 409 →
 *   토스트로 비활성화 유도(X-1, 레퍼런스의 "삭제된 사용자" 카피는 폐기).
 * 마지막 활성 SUPER_ADMIN 의 강등·비활성·삭제는 백엔드 409 → 에러 토스트.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AdminShell,
  Topbar,
  Table,
  RowMenu,
  RoleBadge,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  useToast,
  useAuth,
  IconPlus,
  IconUsers,
  IconEdit,
  IconTrash,
} from "@/components/admin";
import { AdminApiError } from "@/lib/admin";
import {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  resetOtp,
  type AdminUserPublic,
  type UserCreateRequest,
  type UserUpdateRequest,
} from "@/lib/admin/users";
import { fmtRelative } from "@/components/admin/dashboard/format";
import { UserModal, type UserFormValues } from "./UserModal";

export default function AdminUsersPage() {
  const { toast } = useToast();
  const { user: me } = useAuth();

  const [rows, setRows] = useState<AdminUserPublic[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  // 모달(추가/편집)
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminUserPublic | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // 삭제 확인
  const [deleteTarget, setDeleteTarget] = useState<AdminUserPublic | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await listUsers();
      setRows(res.content);
    } catch {
      setRows([]);
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── 모달 열기 ──
  const openCreate = () => {
    setEditTarget(null);
    setFieldErrors({});
    setModalOpen(true);
  };
  const openEdit = (u: AdminUserPublic) => {
    setEditTarget(u);
    setFieldErrors({});
    setModalOpen(true);
  };
  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  // ── 저장(생성/수정) ──
  const handleSubmit = useCallback(
    async (values: UserFormValues) => {
      setSaving(true);
      setFieldErrors({});
      try {
        if (editTarget) {
          // 부분 갱신 — password 는 입력 있을 때만 전송(빈 값은 미변경).
          const body: UserUpdateRequest = {
            role: values.role,
            displayName: values.displayName,
            bio: values.bio,
            avatar: values.avatar,
            isActive: values.isActive,
            penNames: values.penNames,
          };
          if (values.password) body.password = values.password;
          await updateUser(editTarget.id, body);
          toast("계정을 수정했습니다");
        } else {
          const body: UserCreateRequest = {
            username: values.username,
            password: values.password,
            role: values.role,
            displayName: values.displayName,
            bio: values.bio || undefined,
            avatar: values.avatar || undefined,
          };
          await createUser(body);
          toast("계정을 추가했습니다");
        }
        setModalOpen(false);
        await load();
      } catch (err) {
        if (err instanceof AdminApiError) {
          // 409(CONFLICT): username 중복 또는 마지막 SUPER_ADMIN 가드 → 토스트.
          if (err.status === 409) {
            toast(err.message, "err");
          } else if (err.fields && Object.keys(err.fields).length > 0) {
            // 422 필드 검증 → 모달 인라인 에러.
            setFieldErrors(err.fields);
          } else {
            toast(err.message || "저장에 실패했습니다", "err");
          }
        } else {
          toast("저장에 실패했습니다", "err");
        }
      } finally {
        setSaving(false);
      }
    },
    [editTarget, load, toast],
  );

  // ── OTP 재설정(모달 내부 + 행 메뉴 공용) ──
  const handleResetOtp = useCallback(
    async (u: AdminUserPublic) => {
      try {
        await resetOtp(u.id);
        toast(`${u.displayName}님의 OTP를 재설정했습니다`);
        await load();
        // 편집 모달이 열린 대상이면 상태 동기화.
        setEditTarget((cur) =>
          cur && cur.id === u.id ? { ...cur, otpEnabled: false } : cur,
        );
      } catch {
        toast("OTP 재설정에 실패했습니다", "err");
      }
    },
    [load, toast],
  );

  // ── 삭제 ──
  const performDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteUser(deleteTarget.id);
      toast("계정을 삭제했습니다");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      // 409: 작성 글 있음 또는 마지막 SUPER_ADMIN → 비활성화 유도 안내.
      if (err instanceof AdminApiError && err.status === 409) {
        toast(err.message, "err");
      } else {
        toast("삭제에 실패했습니다", "err");
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget, load, toast]);

  const avatarInitial = (u: AdminUserPublic) =>
    (u.displayName || u.username || "?").trim().charAt(0) || "?";

  const summary = rows
    ? `총 ${rows.length.toLocaleString("ko-KR")}개의 계정`
    : "불러오는 중…";

  return (
    <AdminShell>
      <Topbar
        title="관리자 계정"
        actions={
          <button type="button" className="btn primary" onClick={openCreate}>
            <IconPlus />
            계정 추가
          </button>
        }
      />
      <main className="page-body narrow">
        <div className="page-h">
          <h1>관리자 계정</h1>
          <p>{summary}</p>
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
              icon={<IconUsers />}
              title={
                loadError
                  ? "계정을 불러오지 못했습니다"
                  : "아직 계정이 없습니다"
              }
              description={
                loadError
                  ? "잠시 후 다시 시도해주세요."
                  : "첫 관리자 계정을 추가해보세요."
              }
              action={
                loadError ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void load()}
                  >
                    다시 시도
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn primary"
                    onClick={openCreate}
                  >
                    <IconPlus />
                    계정 추가
                  </button>
                )
              }
            />
          ) : (
            <Table
              columns={[
                { key: "avatar", tight: true, label: "" },
                { key: "username", label: "아이디" },
                { key: "displayName", label: "표시명" },
                { key: "role", label: "역할" },
                { key: "otp", label: "OTP" },
                { key: "lastLogin", label: "최근 로그인" },
                { key: "menu", label: "" },
              ]}
            >
              {rows.map((u) => {
                return (
                  <tr key={u.id} style={{ opacity: u.isActive ? 1 : 0.55 }}>
                    <td>
                      <span className="avatar sm" aria-hidden>
                        {u.avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={u.avatar}
                            alt=""
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              borderRadius: "50%",
                            }}
                          />
                        ) : (
                          avatarInitial(u)
                        )}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 13 }}>
                      {u.username}
                      {!u.isActive && (
                        <>
                          {" "}
                          <span className="badge draft">비활성</span>
                        </>
                      )}
                    </td>
                    <td style={{ fontWeight: 600 }}>{u.displayName}</td>
                    <td>
                      <RoleBadge role={u.role} />
                    </td>
                    <td>
                      {u.otpEnabled ? (
                        <span className="badge published">
                          <span className="dot" />
                          등록됨
                        </span>
                      ) : (
                        <span className="badge draft">
                          <span className="dot" />
                          미등록
                        </span>
                      )}
                    </td>
                    <td className="faint">{fmtRelative(u.lastLoginAt)}</td>
                    <td>
                      <RowMenu
                        ariaLabel={`${u.displayName} 작업`}
                        items={[
                          {
                            label: "편집",
                            icon: <IconEdit />,
                            onSelect: () => openEdit(u),
                          },
                          {
                            label: "OTP 재설정",
                            icon: <IconRefresh />,
                            onSelect: () => void handleResetOtp(u),
                          },
                          {
                            label: "삭제",
                            icon: <IconTrash />,
                            danger: true,
                            separated: true,
                            onSelect: () => setDeleteTarget(u),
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

      <UserModal
        open={modalOpen}
        target={editTarget}
        onClose={closeModal}
        onSubmit={(v) => void handleSubmit(v)}
        busy={saving}
        fieldErrors={fieldErrors}
        isSelf={!!editTarget && me?.id === editTarget.id}
        onResetOtp={
          editTarget ? () => void handleResetOtp(editTarget) : undefined
        }
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void performDelete()}
        title="계정을 삭제할까요?"
        message="작성한 글이 있는 계정은 삭제할 수 없습니다. 그런 경우 비활성화로 전환해 주세요. 이 작업은 되돌릴 수 없습니다."
        confirmLabel="삭제"
        danger
        pending={deleting}
      />
    </AdminShell>
  );
}

/** OTP 재설정용 새로고침(회전 화살표) 아이콘 — 공통 세트에 없어 로컬 정의. */
function IconRefresh() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 1 3 6.7L3 16" />
      <path d="M3 21v-5h5" />
    </svg>
  );
}
