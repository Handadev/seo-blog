/*
 * 행 드롭다운 메뉴 (M6 — T6.15). 레퍼런스 [data-menu] spawnMenu 패턴을
 * React 포털 + 고정 위치로 이식. 트리거 버튼(... ) 클릭 시 메뉴를 띄운다.
 *
 *   <RowMenu items={[
 *     {label:"편집", icon:<IconEdit/>, onSelect:()=>edit(id)},
 *     {label:"삭제", icon:<IconTrash/>, danger:true, onSelect:()=>del(id)},
 *   ]} />
 *
 * Escape·바깥 클릭·스크롤 시 닫힌다(레퍼런스 동작 동일).
 */
"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { IconMore } from "./icons";

export interface RowMenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  /** 항목 위에 구분선 표시. */
  separated?: boolean;
}

export interface RowMenuProps {
  items: RowMenuItem[];
  /** 트리거 접근성 라벨. */
  ariaLabel?: string;
}

export function RowMenu({ items, ariaLabel = "행 메뉴" }: RowMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  // 포털은 .admin-root 밖(body)에 마운트돼 스코프드 admin CSS·테마 토큰이 안 먹는다.
  // 래퍼에 .admin-root + 현재 data-admin-theme 를 복제해 메뉴 스타일·다크모드를 정합시킨다.
  const [theme, setTheme] = useState("light");

  const close = useCallback(() => setOpen(false), []);

  // 트리거 기준으로 메뉴를 우측 정렬 배치(뷰포트 하단 넘으면 위로).
  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const mw = menuRef.current.offsetWidth;
    const mh = menuRef.current.offsetHeight;
    let left = r.right - mw;
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = r.top - mh - 6;
    if (left < 8) left = 8;
    setPos({ left, top });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onScroll = () => close();
    const onClick = (e: MouseEvent) => {
      if (
        menuRef.current?.contains(e.target as Node) ||
        triggerRef.current?.contains(e.target as Node)
      ) {
        return;
      }
      close();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("click", onClick);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn sm bare"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          // 열기 직전 현재 admin 테마를 읽어 포털 래퍼에 복제(다크/라이트 정합).
          setTheme(
            document
              .querySelector(".admin-root")
              ?.getAttribute("data-admin-theme") ?? "light",
          );
          setOpen((v) => !v);
        }}
      >
        <IconMore />
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          // .admin-root 래퍼로 스코프드 CSS·CSS 변수·테마를 포털 subtree 에 적용.
          // 메뉴가 position:fixed 라 래퍼 자체는 레이아웃 박스를 만들지 않는다(불가시).
          <div className="admin-root" data-admin-theme={theme}>
            <div
              ref={menuRef}
              className="menu"
              role="menu"
              style={{ position: "fixed", left: pos.left, top: pos.top }}
            >
              {items.map((item, i) => (
                <div key={i}>
                  {item.separated && i > 0 && <div className="menu-sep" />}
                  <button
                    type="button"
                    role="menuitem"
                    className={`menu-item${item.danger ? " danger" : ""}`}
                    onClick={() => {
                      close();
                      item.onSelect();
                    }}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
