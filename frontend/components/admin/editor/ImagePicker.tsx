/*
 * 커버/OG 이미지 선택기 (M6 — T6.20, 레퍼런스 .cover-preview).
 * 미리보기 + 변경 버튼. 파일 선택 → uploadImage → url 콜백. alt 는 상위에서 별도 관리.
 */
"use client";

import { useRef, useState } from "react";
import { uploadApi, AdminApiError } from "@/lib/admin";
import { useToast } from "@/components/admin";
import { IconImage } from "./editor-icons";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function ImagePicker({
  url,
  alt,
  onUploaded,
}: {
  url: string;
  alt: string;
  /** 업로드 완료 시 large variant URL. */
  onUploaded: (url: string) => void;
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handle = async (file: File | null | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      toast("JPG·PNG·WebP·AVIF·GIF 만 업로드할 수 있습니다", "err");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast("이미지는 최대 10MB 까지 가능합니다", "err");
      return;
    }
    setBusy(true);
    try {
      // 커버/OG 는 사이트 기본값과 무관하게 webp 고정(M11-D3·M13-D4 — 소셜 스크래퍼 호환).
      // M13-D7: 커버/OG 업로드도 media 에 기록(usage=cover_og)해 라이브러리에서 재사용 가능.
      const res = await uploadApi.uploadImage(file, {
        alt,
        format: "webp",
        usage: "cover_og",
      });
      onUploaded(res.variants.large || res.url);
      toast("이미지가 업로드되었습니다");
    } catch (err) {
      const msg = err instanceof AdminApiError ? err.message : "이미지 업로드 실패";
      toast(msg, "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cover-preview" style={{ marginBottom: 12 }}>
      {url ? (
        // 사용자 업로드 미리보기 — next/image 최적화 대상 아님(외부/오리진 변동). 의도적 <img>.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt || "커버 미리보기"} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <IconImage />
      )}
      <button
        type="button"
        className="btn sm change"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? "업로드 중…" : "변경"}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        hidden
        onChange={(e) => handle(e.target.files?.[0])}
      />
    </div>
  );
}
