/*
 * 사이드바 브랜드 락업 (M6 — T6.15). 레퍼런스 .sb-brand 구조.
 * 모노그램 마크 + 사이트명 + "ADMIN" 서브라벨. 접힌 상태에선 name/sub 숨김(CSS).
 *
 * M9(브랜드 동적화): 관리자 셸은 클라이언트 트리(Sidebar "use client")라 서버 fetch 불가 →
 * 마운트 시 same-origin `GET /api/settings`(공개·무인증)로 브랜드를 읽어 갱신한다(ViewCount 패턴, I-9).
 * 첫 렌더·fetch 실패 시 정적 폴백(DEFAULT_BRANDING)으로 즉시 표시 — 깜빡임 최소화.
 */
"use client";

import { useEffect, useState } from "react";
import { DEFAULT_BRANDING } from "@/lib/site";
import type { PublicBranding } from "@/lib/types";

/** prod: 상대경로(nginx→백엔드 same-origin) · dev: NEXT_PUBLIC_API_BASE(localhost:8080). */
const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

export function Brand() {
  const [branding, setBranding] = useState<PublicBranding>(DEFAULT_BRANDING);

  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/api/settings`, {
      headers: { Accept: "application/json" },
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { branding?: PublicBranding | null } | null) => {
        if (alive && data?.branding) setBranding(data.branding);
      })
      .catch(() => {
        // 무시 — 정적 폴백 유지(관리자 셸은 항상 렌더).
      });
    return () => {
      alive = false;
    };
  }, []);

  const name = branding.nameKo || DEFAULT_BRANDING.nameKo;
  const useImage = branding.logoMode === "image" && !!branding.logoUrl;

  return (
    <div className="sb-brand">
      <span className={`mark${useImage ? " has-img" : ""}`} aria-hidden="true">
        {useImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt={name} src={branding.logoUrl ?? ""} />
        ) : (
          (branding.monogram || name.slice(0, 1))
        )}
      </span>
      <span className="sub-wrap">
        <span className="name">{name}</span>
        <span className="sub" style={{ display: "block" }}>
          ADMIN
        </span>
      </span>
    </div>
  );
}
