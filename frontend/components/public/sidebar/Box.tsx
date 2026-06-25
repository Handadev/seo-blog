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
      {/* 섹션 제목 — 의미상 heading(h2). h1(본문 제목) 다음 레벨로 heading-order 충족. 스타일은 클래스 기반이라 불변. */}
      <h2 className="box-title">{title}</h2>
      {children}
    </div>
  );
}
