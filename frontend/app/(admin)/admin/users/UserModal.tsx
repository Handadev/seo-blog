/*
 * 계정 추가/편집 모달 (M7 — T7.8). screen-spec §5.9, 레퍼런스 admin/accounts.html #acc-modal.
 *
 * 3섹션:
 *  ① 계정    — 아이디(편집 시 잠금)·역할 select·비밀번호(편집 시 "변경 시에만")·활성 switch
 *  ② 프로필  — 표시명·소개(bio)·아바타(uploadImage 재사용)
 *  ③ OTP     — 등록 상태 + 재설정(편집 시에만, 부모가 처리)
 *
 * 저장: 생성=createUser(UserCreateRequest), 편집=updateUser(부분 갱신). 부모가 API 를
 * 호출하고, 이 모달은 폼 상태·검증·필드 에러만 책임진다. 422 fields 를 부모가 setFieldErrors 로
 * 주입한다(예: username 중복은 409 → 부모 토스트, 비밀번호 길이는 422 → 인라인).
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Modal, Select, useToast, IconUser } from "@/components/admin";
import { uploadApi } from "@/lib/admin";
import type { AdminRole } from "@/lib/admin";
import type { AdminUserPublic } from "@/lib/admin/users";

const ROLE_OPTIONS = [
  { value: "EDITOR", label: "EDITOR — 콘텐츠 작성 전용" },
  { value: "SUPER_ADMIN", label: "SUPER_ADMIN — 전체 권한" },
];

/** 부모가 저장 시 받는 폼 값. 편집 모드에선 password 가 비어 있으면 미전송(변경 없음). */
export interface UserFormValues {
  username: string;
  role: AdminRole;
  password: string;
  displayName: string;
  bio: string;
  avatar: string;
  isActive: boolean;
}

export interface UserModalProps {
  open: boolean;
  /** 편집 대상(있으면 편집 모드). null 이면 신규. */
  target: AdminUserPublic | null;
  onClose: () => void;
  /** 저장 — 부모가 create/update 호출. 성공/실패는 부모가 처리. */
  onSubmit: (values: UserFormValues) => void;
  /** 저장 진행 중(버튼 비활성). */
  busy?: boolean;
  /** 서버 검증 에러(필드명→메시지). username·password 등. */
  fieldErrors?: Record<string, string>;
  /** OTP 재설정(편집 모드 전용) — 부모가 resetOtp 호출. */
  onResetOtp?: () => void;
  /** 이 계정이 자기 자신(현재 로그인 사용자)인지 — 활성 토글 등 가드 안내용. */
  isSelf?: boolean;
}

export function UserModal({
  open,
  target,
  onClose,
  onSubmit,
  busy = false,
  fieldErrors = {},
  onResetOtp,
  isSelf = false,
}: UserModalProps) {
  const { toast } = useToast();
  const isEdit = target !== null;
  const fileRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState("");
  const [role, setRole] = useState<AdminRole>("EDITOR");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [uploading, setUploading] = useState(false);

  // 모달이 열릴 때 대상 기준으로 폼을 초기화한다.
  useEffect(() => {
    if (!open) return;
    setUsername(target?.username ?? "");
    setRole(target?.role ?? "EDITOR");
    setPassword("");
    setDisplayName(target?.displayName ?? "");
    setBio(target?.bio ?? "");
    setAvatar(target?.avatar ?? "");
    setIsActive(target?.isActive ?? true);
  }, [open, target]);

  const submit = () => {
    onSubmit({
      username: username.trim(),
      role,
      password,
      displayName: displayName.trim(),
      bio: bio.trim(),
      avatar,
      isActive,
    });
  };

  const pickAvatar = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadApi.uploadImage(file, {
        alt: displayName || username,
        usage: "cover_og",
      });
      setAvatar(res.variants.thumb || res.url);
      toast("아바타를 업로드했습니다");
    } catch {
      toast("아바타 업로드에 실패했습니다", "err");
    } finally {
      setUploading(false);
    }
  };

  const initial = (displayName || username || "?").trim().charAt(0) || "?";

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={isEdit ? "계정 편집" : "계정 추가"}
      footer={
        <>
          <button
            type="button"
            className="btn ghost"
            onClick={onClose}
            disabled={busy}
          >
            취소
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={submit}
            disabled={busy || uploading}
          >
            저장
          </button>
        </>
      }
    >
      {/* ① 계정 */}
      <div className="sb-group-label" style={{ margin: "0 0 12px" }}>
        계정
      </div>
      <div className="grid-2">
        <div className="field">
          <label className="label">
            아이디 {!isEdit && <span className="req">*</span>}
          </label>
          <input
            className={`input mono${fieldErrors.username ? " err" : ""}`}
            style={{ fontSize: 13 }}
            placeholder="editor3"
            value={username}
            // 아이디는 생성 시에만 입력 — 편집 시 변경 불가(로그인 식별자).
            disabled={isEdit}
            onChange={(e) => setUsername(e.target.value)}
            aria-label="아이디"
          />
          {fieldErrors.username && (
            <p className="err-msg">{fieldErrors.username}</p>
          )}
        </div>
        <div className="field">
          <label className="label">
            역할 {!isEdit && <span className="req">*</span>}
          </label>
          <Select
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRole)}
            options={ROLE_OPTIONS}
            aria-label="역할"
          />
          {isSelf && (
            <p className="hint">
              본인 계정의 역할 강등은 마지막 관리자일 경우 거부될 수 있습니다.
            </p>
          )}
        </div>
      </div>
      <div className="field">
        <label className="label">
          비밀번호 {!isEdit && <span className="req">*</span>}
        </label>
        <input
          className={`input${fieldErrors.password ? " err" : ""}`}
          type="password"
          placeholder={isEdit ? "변경하려면 새 비밀번호 입력" : "••••••••"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-label="비밀번호"
        />
        {fieldErrors.password ? (
          <p className="err-msg">{fieldErrors.password}</p>
        ) : (
          <p className="hint">
            8자 이상.{" "}
            {isEdit && "비워두면 기존 비밀번호를 유지합니다."}
          </p>
        )}
      </div>

      {/* ② 작성자 프로필 */}
      <div className="sb-group-label" style={{ margin: "22px 0 12px" }}>
        작성자 프로필{" "}
        <span
          className="faint"
          style={{
            fontWeight: 500,
            textTransform: "none",
            letterSpacing: 0,
          }}
        >
          — 글에 노출됩니다
        </span>
      </div>
      <div className="flex gap-16" style={{ alignItems: "flex-start" }}>
        <div style={{ textAlign: "center" }}>
          <button
            type="button"
            className="avatar lg"
            style={{
              marginBottom: 8,
              cursor: "pointer",
              padding: 0,
              border: "none",
              overflow: "hidden",
            }}
            onClick={() => fileRef.current?.click()}
            aria-label="아바타 선택"
          >
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatar}
                alt=""
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              initial
            )}
          </button>
          <div>
            <button
              type="button"
              className="btn sm"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? "업로드 중…" : "아바타"}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void pickAvatar(f);
              e.target.value = "";
            }}
          />
        </div>
        <div style={{ flex: 1 }}>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="label">
              표시명 {!isEdit && <span className="req">*</span>}
            </label>
            <input
              className={`input${fieldErrors.displayName ? " err" : ""}`}
              placeholder="예: 정테크"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              aria-label="표시명"
            />
            {fieldErrors.displayName && (
              <p className="err-msg">{fieldErrors.displayName}</p>
            )}
          </div>
          <div className="field">
            <label className="label">소개 (bio)</label>
            <textarea
              className="textarea"
              style={{ minHeight: 64 }}
              placeholder="작성자 소개를 입력하세요"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              aria-label="소개"
            />
          </div>
        </div>
      </div>

      {/* ③ 활성 상태 (편집 시) + 2단계 인증 */}
      {isEdit && (
        <>
          <div className="sb-group-label" style={{ margin: "22px 0 12px" }}>
            계정 상태
          </div>
          <div
            className="switch-row"
            style={{
              padding: "12px 14px",
              border: "1px solid var(--border)",
              borderRadius: 9,
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>활성 계정</div>
              <div className="faint" style={{ fontSize: 12 }}>
                비활성화하면 다음 로그인이 거부됩니다(삭제 대신 권장).
              </div>
            </div>
            <button
              type="button"
              className={`switch${isActive ? " on" : ""}`}
              role="switch"
              aria-checked={isActive}
              aria-label="활성 계정"
              onClick={() => setIsActive((v) => !v)}
            />
          </div>
        </>
      )}

      <div className="sb-group-label" style={{ margin: "22px 0 12px" }}>
        2단계 인증 (OTP)
      </div>
      <div
        className="switch-row"
        style={{
          padding: "12px 14px",
          border: "1px solid var(--border)",
          borderRadius: 9,
        }}
      >
        <div>
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>
            <span
              className="flex items-center"
              style={{ display: "inline-flex", gap: 6 }}
            >
              <IconUser width={15} height={15} />
              OTP 등록 상태
            </span>
          </div>
          <div className="faint" style={{ fontSize: 12 }}>
            {isEdit
              ? target?.otpEnabled
                ? "등록됨 — 재설정 시 다음 로그인에서 다시 등록합니다."
                : "미등록 — 최초 로그인 시 등록을 요구합니다."
              : "최초 로그인 시 등록을 요구합니다."}
          </div>
        </div>
        {isEdit && onResetOtp && (
          <button
            type="button"
            className="btn sm"
            onClick={onResetOtp}
            disabled={busy}
          >
            재설정
          </button>
        )}
      </div>
    </Modal>
  );
}
