/*
 * 모달 (M6 — T6.15). 레퍼런스 .overlay/.modal 구조를 controlled 컴포넌트로 이식.
 * Escape·오버레이 클릭으로 닫힘. open=false 면 DOM 미렌더(전이 단순화).
 *
 *   <Modal open={open} onClose={close} title="제목" footer={<>…버튼…</>}>
 *     본문
 *   </Modal>
 */
"use client";

import { useEffect, type ReactNode } from "react";
import { IconClose } from "./icons";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  /** 하단 액션 영역(버튼 등). */
  footer?: ReactNode;
  /** 넓은 모달(max 600px). */
  wide?: boolean;
  /** .modal 에 덧붙일 클래스(예: 라이브러리 모달 lib-modal — 폭·그리드 오버라이드). */
  className?: string;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
  className,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="overlay open"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal${wide ? " wide" : ""}${className ? ` ${className}` : ""}`}
        role="dialog"
        aria-modal="true"
      >
        {title !== undefined && (
          <div className="modal-head">
            <h3>{title}</h3>
            <button
              type="button"
              className="icon-btn bare"
              aria-label="닫기"
              onClick={onClose}
            >
              <IconClose />
            </button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
