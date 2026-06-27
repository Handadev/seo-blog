/*
 * 태그 자동완성 데이터 훅 (TagInput 뷰와 분리).
 *
 * 전략(A안): 에디터 진입 시 listTags()(전체)를 모듈 레벨로 1회 캐시하고, 키 입력마다
 * 서버를 다시 치지 않고 클라이언트에서 필터링·정렬한다. 나중에 서버검색 방식으로 바꿀 때
 * 이 파일 내부(loadAllTags/필터링)만 교체하면 된다 — TagInput.tsx 는 뷰/키보드만 담당.
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { listTags, type AdminTag } from "@/lib/admin/tags";

/** 후보 1건(뷰가 쓰는 최소 형태). */
export interface TagSuggestion {
  slug: string;
  name: string;
  postCount: number;
}

/** 훅 반환 — 후보 목록 + 입력어 정확 일치 여부(create 행 표시 판정용). */
export interface TagSuggestionResult {
  /** 표시할 후보(캡 없음 — 전체 매칭, 드롭다운이 max-height 로 스크롤). */
  items: TagSuggestion[];
  /** 입력어(q)가 기존 태그명과 정확히 같거나 이미 추가됐으면 true → "새 태그 추가" 행 숨김. */
  hasExact: boolean;
}

// 모듈 레벨 캐시 — 에디터는 새 글/편집마다 마운트되므로 세션 내 중복 호출을 막는다.
// 한번 채워지면 재사용(실패 Promise 는 버려 다음 마운트에서 재시도 가능).
// ⚠️ 한계(A안 의도된 동작): 같은 세션에서 방금 즉석 생성한 태그는 캐시 로드 시점(페이지
//    진입 시) 이후에 백엔드에 생성되므로 드롭다운 후보로 나타나지 않는다. 페이지를 새로
//    고침하면 최신 목록이 반영된다. 나중에 서버검색 방식으로 전환 시 이 캐시만 교체하면 된다.
let cache: Promise<AdminTag[]> | null = null;

/** 전체 태그를 모듈 캐시된 Promise 로 반환. */
function loadAllTags(): Promise<AdminTag[]> {
  if (!cache) {
    cache = listTags().catch((err) => {
      cache = null; // 실패 시 캐시 비워 재시도 허용
      throw err;
    });
  }
  return cache;
}

/** postCount 내림차순, 동수는 name 가나다순. */
function byPopularity(a: TagSuggestion, b: TagSuggestion): number {
  if (b.postCount !== a.postCount) return b.postCount - a.postCount;
  return a.name.localeCompare(b.name, "ko");
}

/**
 * draft·이미 추가된 태그를 받아 표시할 후보 목록을 만든다.
 * - draft 비어있으면 인기 태그 전체(포커스 시, 인기순).
 * - draft 있으면 substring(대소문자 무관) 매칭, prefix 매칭 우선.
 * - alreadyAdded 는 후보에서 제외(대소문자 무관, add() 중복 판정과 일관).
 * - 캡 없음: 매칭 전체 반환(드롭다운이 max-height + 스크롤로 처리).
 */
export function useTagSuggestions(
  draft: string,
  alreadyAdded: string[],
): TagSuggestionResult {
  const [all, setAll] = useState<AdminTag[]>([]);

  useEffect(() => {
    let alive = true;
    loadAllTags()
      .then((tags) => {
        if (alive) setAll(tags);
      })
      .catch(() => {
        // 자동완성은 보조 기능 — 로드 실패해도 즉석 생성은 그대로 동작.
      });
    return () => {
      alive = false;
    };
  }, []);

  const addedLower = useMemo(
    () => new Set(alreadyAdded.map((t) => t.toLowerCase())),
    [alreadyAdded],
  );

  return useMemo(() => {
    const candidates = all.filter((t) => !addedLower.has(t.name.toLowerCase()));
    const q = draft.trim().replace(/^#+/, "").toLowerCase();

    // 정확 일치: q 가 (추가 여부 무관) 기존 태그명과 같거나 이미 추가됨 → create 행 숨김.
    const hasExact =
      q.length > 0 &&
      (addedLower.has(q) || all.some((t) => t.name.toLowerCase() === q));

    if (!q) {
      return { items: [...candidates].sort(byPopularity), hasExact };
    }

    const matched = candidates.filter((t) => t.name.toLowerCase().includes(q));
    // prefix 매칭 우선, 그 안에서 인기순.
    matched.sort((a, b) => {
      const ap = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bp = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      if (ap !== bp) return ap - bp;
      return byPopularity(a, b);
    });
    return { items: matched, hasExact };
  }, [all, addedLower, draft]);
}
