/*
 * 미디어 라이브러리 API (M13 — api-spec §5, screen-spec editor-media).
 * 권한 EDITOR↑(프록시/백엔드 강제). CSRF 는 client.ts 가 자동 처리.
 *
 * 영구 라이브러리(media 테이블)를 페이징 조회·삭제한다. 업로드 기록은 upload.ts(uploadImage)가
 * 담당하므로 여기엔 list/delete 만 둔다.
 */

import { adminFetch } from "./client";
import type {
  MediaBookmarkResult,
  MediaGcReport,
  MediaListParams,
  MediaListResponse,
} from "./types";

/**
 * 미디어 목록 — 최신순 페이징. q 는 파일명·alt 부분일치(옵션). bookmarked=true 면 북마크만(M17). no-store.
 */
export function listMedia(params: MediaListParams = {}): Promise<MediaListResponse> {
  const sp = new URLSearchParams();
  if (params.page != null) sp.set("page", String(params.page));
  if (params.size != null) sp.set("size", String(params.size));
  const q = params.q?.trim();
  if (q) sp.set("q", q);
  if (params.bookmarked) sp.set("bookmarked", "true");
  const qs = sp.toString();
  return adminFetch<MediaListResponse>(`/api/admin/media${qs ? `?${qs}` : ""}`);
}

/**
 * 북마크 토글 — 갱신된 상태 반환(M17). 권한 EDITOR↑. CSRF 자동.
 */
export function setBookmark(id: number, bookmarked: boolean): Promise<MediaBookmarkResult> {
  return adminFetch<MediaBookmarkResult>(`/api/admin/media/${id}/bookmark`, {
    method: "PATCH",
    json: { bookmarked },
  });
}

/**
 * 미디어 삭제 — 204 성공. **다른 글에서 참조 중이면 409(CONFLICT)** — 호출측이 토스트로 안내.
 * (ref-count 는 백엔드가 posts.body LIKE '%url%' 전수 검사, M13-D5.)
 */
export function deleteMedia(id: number): Promise<void> {
  return adminFetch<void>(`/api/admin/media/${id}`, { method: "DELETE" });
}

/**
 * 미사용 미디어 정리(GC) — **SUPER_ADMIN 전용**(M14-D3). dryRun=true(기본) 면 후보
 * 집계·샘플만 반환하고 삭제하지 않으며, false 면 실삭제 후 deleted*·freedBytes 를 채운다.
 * 보존기간 이내 최근 업로드는 백엔드가 자동 보호한다(M14-D4).
 */
export function runMediaGc(dryRun: boolean): Promise<MediaGcReport> {
  return adminFetch<MediaGcReport>(
    `/api/admin/media/gc?dryRun=${dryRun}`,
    { method: "POST" },
  );
}
