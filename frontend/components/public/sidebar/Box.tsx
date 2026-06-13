/*
 * 사이드바/위젯 박스 (.box — 레퍼런스 사이드바 공통 래퍼).
 *
 * box-title(좌측 액센트 바 자동) + 내용. newsletter 변형은 variant="newsletter".
 */
import type { ReactNode } from "react";

interface BoxProps {
  title: string;
  variant?: "default" | "newsletter";
  children: ReactNode;
}

export function Box({ title, variant = "default", children }: BoxProps) {
  const cls = variant === "newsletter" ? "box newsletter-box" : "box";
  return (
    <div className={cls}>
      <p className="box-title">{title}</p>
      {children}
    </div>
  );
}
