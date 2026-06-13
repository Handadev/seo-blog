/*
 * 카테고리 로더 (M6 — T6.20). 에디터 설정 패널의 카테고리 셀렉트용.
 *
 * 카테고리는 공개 엔드포인트(GET /api/categories, ContentResponse<CategoryDto>)다.
 * 브라우저에서 same-origin 으로 호출(배포 시 프록시가 백엔드로 전달) — admin 클라이언트 아님.
 * 실패해도 화면을 막지 않고 빈 목록으로 둔다(저장 시 백엔드가 categoryId 검증).
 */
"use client";

import { useEffect, useState } from "react";
import type { CategoryDto, ContentResponse } from "@/lib/types";

export function useCategories(): CategoryDto[] {
  const [categories, setCategories] = useState<CategoryDto[]>([]);

  useEffect(() => {
    let alive = true;
    fetch("/api/categories", { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? (r.json() as Promise<ContentResponse<CategoryDto>>) : null))
      .then((data) => {
        if (alive && data) setCategories(data.content ?? []);
      })
      .catch(() => {
        /* 무시 — 빈 목록 유지 */
      });
    return () => {
      alive = false;
    };
  }, []);

  return categories;
}
