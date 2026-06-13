/*
 * 확인 다이얼로그 (M6 — T6.15). 삭제 등 파괴적 동작 확인용.
 * Modal 위에 danger 아이콘 + 확인/취소 버튼을 얹은 프리셋.
 *
 *   <ConfirmDialog open={open} onClose={close} onConfirm={doDelete}
 *     title="글 삭제" message="되돌릴 수 없습니다." confirmLabel="삭제"
 *     danger pending={deleting} />
 */
"use client";

import type { ReactNode } from "react";
import { Modal } from "./Modal";
import { IconAlert } from "./icons";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 파괴적 동작(빨간 확인 버튼 + 경고 아이콘). */
  danger?: boolean;
  /** 진행 중(확인 버튼 비활성). */
  pending?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "확인",
  cancelLabel = "취소",
  danger = false,
  pending = false,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button
            type="button"
            className="btn ghost"
            onClick={onClose}
            disabled={pending}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? "danger-solid" : "primary"}`}
            onClick={onConfirm}
            disabled={pending}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex gap-12 items-center">
        {danger && (
          <span className="danger-icon">
            <IconAlert />
          </span>
        )}
        {message && <p className="muted">{message}</p>}
      </div>
    </Modal>
  );
}
