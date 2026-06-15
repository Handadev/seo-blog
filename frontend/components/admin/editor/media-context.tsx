/*
 * 미디어 라이브러리 공유 상태 (M13).
 *
 * 본문 에디터(BodyEditor)·우측 사이드 패널(MediaPanel, SidePanels 내부)이 같은 라이브러리 상태를
 * 공유해야 한다. BodyEditor 는 TipTap editor 인스턴스를 소유하므로, BodyEditor 가 useMediaLibrary
 * 로 상태를 만들고 이 컨텍스트로 publish → MediaPanel 이 consume 한다. PostEditor 가 Provider 로
 * 두 영역을 감싼다(빈 기본값 → BodyEditor 가 value 주입).
 *
 * "이 글에 사용 중" 판정은 D2b 에 따라 **본문 figure img src ↔ media.url 매칭**으로 한다
 * (data-media-id 의존 금지 — 발행 시 살균이 제거하므로 재편집 라운드트립에서 신뢰 불가).
 */
"use client";

import { createContext, useContext } from "react";
import type { MediaItem } from "@/lib/admin";

export interface MediaController {
  /** 라이브러리에 사용 중(현재 본문 img src 와 매칭되는) URL 집합. */
  usedUrls: Set<string>;
  /** 현재 본문에 삽입된 미디어(본문 등장 순서) — 사이드 패널 컴팩트 그리드용. */
  docMedia: MediaItem[];
  /** 라이브러리 모달 열기(탭 선택). */
  openLibrary: (tab?: "all" | "doc") => void;
  /** 본문 위치로 스크롤·플래시(URL 매칭). */
  locate: (url: string) => void;
}

const NOOP: MediaController = {
  usedUrls: new Set(),
  docMedia: [],
  openLibrary: () => {},
  locate: () => {},
};

export const MediaContext = createContext<MediaController>(NOOP);

export function useMedia(): MediaController {
  return useContext(MediaContext);
}
