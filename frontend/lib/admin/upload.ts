/*
 * 이미지 업로드 API (api-spec §5). 권한 EDITOR↑. multipart/form-data.
 */

import { adminFetch } from "./client";
import type { UploadResult } from "./types";

/**
 * 이미지 업로드 — multipart(file + alt). variants(thumb/body/large) + 치수 반환.
 * 에러: 413(PAYLOAD_TOO_LARGE)·415(UNSUPPORTED_MEDIA_TYPE)·422(VALIDATION_FAILED).
 * Content-Type 은 FormData 가 boundary 와 함께 자동 설정하므로 지정하지 않는다.
 */
export function uploadImage(file: File, alt = ""): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("alt", alt);
  return adminFetch<UploadResult>("/api/admin/upload", {
    method: "POST",
    body: form,
  });
}
