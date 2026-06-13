/*
 * 사이드바 브랜드 락업 (M6 — T6.15). 레퍼런스 .sb-brand 구조.
 * 모노그램 마크 + 사이트명 + "ADMIN" 서브라벨. 접힌 상태에선 name/sub 숨김(CSS).
 */
import { SITE_NAME } from "@/lib/site";

export function Brand() {
  return (
    <div className="sb-brand">
      <span className="mark" aria-hidden="true">
        {SITE_NAME.slice(0, 1)}
      </span>
      <span className="sub-wrap">
        <span className="name">
          {SITE_NAME}
        </span>
        <span className="sub" style={{ display: "block" }}>
          ADMIN
        </span>
      </span>
    </div>
  );
}
