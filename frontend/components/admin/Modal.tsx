/*
 * 모달 (M6 — T6.15). 레퍼런스 .overlay/.modal 구조를 controlled 컴포넌트로 이식.
 * Escape·오버레이 클릭으로 닫힘. open=false 면 DOM 미렌더(전이 단순화).
 *
 *   <Modal open={open} onClose={close} title="제목" footer={<>…버튼…</>}>
 *     본문
 *   </Modal>
 */
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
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
  // 포털 래퍼에 복제할 현재 admin 테마(다크/라이트 정합). 열릴 때 읽는다.
  const [theme, setTheme] = useState("light");

  useEffect(() => {
    if (!open) return;
    setTheme(
      document
        .querySelector(".admin-root")
        ?.getAttribute("data-admin-theme") ?? "light",
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  // 포털로 body 직속에 마운트해, .editor-side(position:sticky) 등 조상이 만든
  // stacking context 트랩을 탈출한다(인라인 렌더 시 overlay z-index:100 이 sticky
  // 컬럼 안에 갇혀 제목·툴바 뒤로 깔리던 문제 해소 — RowMenu 포털과 동일 패턴).
  // .admin-root 래퍼로 스코프드 admin CSS·CSS 변수·테마를 포털 subtree 에 적용한다.
  return createPortal(
    <div className="admin-root" data-admin-theme={theme}>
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
    </div>,
    document.body,
  );
}
