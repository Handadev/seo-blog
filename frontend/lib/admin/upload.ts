/*
 * 이미지 업로드 API (api-spec §5 · M13). 권한 EDITOR↑. multipart/form-data.
 */

import { adminFetch } from "./client";
import type { ImageFormat, UploadResult } from "./types";

/** 업로드 출처(M13-D7) — 본문 삽입 vs 커버/OG. 라이브러리는 둘 다 기록·조회한다. */
export type UploadUsage = "body" | "cover_og";

export interface UploadOptions {
  /** 대체 텍스트(alt). */
  alt?: string;
  /** 저장 포맷 개별 override. "auto"·미지정이면 필드 미전송(서버 기본 사용). */
  format?: ImageFormat;
  /** 표시·검색용 파일명(D8). 빈 문자열·미지정이면 미전송 → 서버가 원본 파일명 사용. */
  filename?: string;
  /** 업로드 출처(D7). 미지정이면 미전송(서버 기본 body). */
  usage?: UploadUsage;
}

/**
 * 이미지 업로드 — multipart(file + alt + format? + filename? + usage?).
 * 응답: media 레코드(id·variants·치수·alt·filename·format·sizeBytes·createdAt).
 * 에러: 413(PAYLOAD_TOO_LARGE)·415(UNSUPPORTED_MEDIA_TYPE)·422(VALIDATION_FAILED).
 * Content-Type 은 FormData 가 boundary 와 함께 자동 설정하므로 지정하지 않는다.
 *
 * format: 저장 포맷 개별 override. 미지정("auto") 이면 필드를 보내지 않는다(서버 기본 사용).
 * filename: 비었으면 미전송 → 서버가 첨부 파일 원본명을 사용(D8).
 */
export function uploadImage(
  file: File,
  opts: UploadOptions = {},
): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("alt", opts.alt ?? "");
  if (opts.format && opts.format !== "auto") {
    form.append("format", opts.format);
  }
  const filename = opts.filename?.trim();
  if (filename) {
    form.append("filename", filename);
  }
  if (opts.usage) {
    form.append("usage", opts.usage);
  }
  return adminFetch<UploadResult>("/api/admin/upload", {
    method: "POST",
    body: form,
  });
}
