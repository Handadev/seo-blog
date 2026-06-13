/*
 * 토스트 (M6 — T6.15). 레퍼런스 admin.js toast() 패턴을 React 컨텍스트로 이식.
 *
 *   const { toast } = useToast();
 *   toast("저장되었습니다");            // ok(기본)
 *   toast("저장 실패", "err");          // 오류
 *
 * 셸 레이아웃이 ToastProvider 로 감싼다. 스택은 .toast-stack(고정 우상단, admin.css).
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { IconCheck, IconClose } from "./icons";

export type ToastType = "ok" | "err";

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  /** 페이드아웃 중 표시(애니메이션). */
  out?: boolean;
}

interface ToastValue {
  toast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastValue | null>(null);

const TTL = 3200;
const OUT_MS = 220;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => {
    // 먼저 out 표시 → 애니메이션 후 실제 제거.
    setItems((cur) => cur.map((t) => (t.id === id ? { ...t, out: true } : t)));
    setTimeout(() => {
      setItems((cur) => cur.filter((t) => t.id !== id));
    }, OUT_MS);
  }, []);

  const toast = useCallback(
    (message: string, type: ToastType = "ok") => {
      const id = ++seq.current;
      setItems((cur) => [...cur, { id, message, type }]);
      setTimeout(() => remove(id), TTL);
    },
    [remove],
  );

  return (
    <ToastContext value={{ toast }}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.type}${t.out ? " out" : ""}`}>
            <span className="ic">
              {t.type === "ok" ? <IconCheck /> : <IconClose />}
            </span>
            <span>{t.message}</span>
            <button
              type="button"
              className="close"
              aria-label="닫기"
              onClick={() => remove(t.id)}
            >
              <IconClose width={13} height={13} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

/** 토스트 훅. ToastProvider 밖에서 호출 시 throw. */
export function useToast(): ToastValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within <ToastProvider>");
  }
  return ctx;
}
