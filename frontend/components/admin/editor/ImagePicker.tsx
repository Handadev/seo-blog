/*
 * 커버/OG 이미지 선택기 (M6 — T6.20, 레퍼런스 .cover-preview).
 * 미리보기 + 변경/라이브러리 버튼.
 *
 *  - 변경(업로드): 파일 선택 → 크롭 모달(M19.7) → 확정 Blob → uploadImage(usage:cover_og) → url 콜백.
 *  - 라이브러리에서 선택(M19.4): 기존 MediaLibrary 모달 재사용 → 선택한 미디어 url 을 커버로 지정.
 *
 * 데이터는 이미 media 테이블·/api/admin/upload 공유(커버도 usage:cover_og 로 기록)라
 * 라이브러리 재사용에 백엔드 변경이 없다. alt 는 상위에서 별도 관리.
 */
"use client";

import { useRef, useState } from "react";
import { uploadApi, AdminApiError } from "@/lib/admin";
import type { MediaItem } from "@/lib/admin";
import { useToast } from "@/components/admin";
import { IconImage } from "./editor-icons";
import { CoverCropModal } from "./CoverCropModal";
import { LibraryModal } from "./MediaLibrary";
import { useMediaLibrary } from "./use-media-library";
import { FocusPicker } from "./FocusPicker";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** 커버 16:9 기본. OG(1200×630)는 cropRatio 로 분기. */
const DEFAULT_RATIO = 16 / 9;

export function ImagePicker({
  url,
  alt,
  onUploaded,
  cropRatio = DEFAULT_RATIO,
  focus,
}: {
  url: string;
  alt: string;
  /** 업로드/선택 완료 시 large variant(또는 선택 미디어) URL. */
  onUploaded: (url: string) => void;
  /** 크롭 프레임 비율(커버 16:9, OG ≈ 1.905). */
  cropRatio?: number;
  /**
   * 포커스 지점 피커 활성화(M21.3 — 커버 전용). 지정 시 미리보기 아래 FocusPicker 노출.
   * OG 등 다른 용도에선 미전달 → 피커 미노출.
   */
  focus?: {
    x: number | null;
    y: number | null;
    onChange: (x: number, y: number) => void;
  };
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // 크롭 대상(파일 선택 후) — null 이면 크롭 모달 닫힘.
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  // 라이브러리 모달 전용 상태(editor 없음 — 커버 선택 용도라 본문 삽입/플래시 미사용).
  const lib = useMediaLibrary(null);

  // 파일 선택 검증 → 크롭 모달 오픈(업로드는 크롭 확정 후).
  const pickFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      toast("JPG·PNG·WebP·AVIF·GIF 만 업로드할 수 있습니다", "err");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast("이미지는 최대 10MB 까지 가능합니다", "err");
      return;
    }
    setCropFile(file);
  };

  // 크롭 확정 → Blob 을 File 로 감싸 업로드(usage:cover_og · webp 고정).
  const handleCropped = async (blob: Blob, name: string) => {
    setCropFile(null);
    const file = new File([blob], name, { type: blob.type });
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

  // 라이브러리에서 선택 → 해당 미디어 url 을 커버로 지정(large variant 우선).
  const handleLibrarySelect = (m: MediaItem) => {
    onUploaded(m.variants.large || m.url);
    setLibraryOpen(false);
    const label = m.filename.length > 22 ? `${m.filename.slice(0, 22)}…` : m.filename;
    toast(`“${label}” 커버로 지정됨`);
  };

  return (
    <>
      <div className="cover-preview" style={{ marginBottom: 8 }}>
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
          onChange={(e) => {
            pickFile(e.target.files?.[0]);
            // 같은 파일 재선택 허용(value 리셋).
            e.target.value = "";
          }}
        />
      </div>

      <button
        type="button"
        className="btn block sm"
        style={{ marginBottom: 12 }}
        disabled={busy}
        onClick={() => setLibraryOpen(true)}
      >
        <IconImage />
        라이브러리에서 선택
      </button>

      {/* 포커스 지점 피커(M21.3 — 커버 전용·focus prop 활성 + 이미지 존재 시). */}
      {focus && url && (
        <FocusPicker
          url={url}
          alt={alt}
          focusX={focus.x}
          focusY={focus.y}
          onChange={focus.onChange}
        />
      )}

      {/* 크롭 모달(M19.7) — 확정 시 Blob 업로드. */}
      <CoverCropModal
        file={cropFile}
        ratio={cropRatio}
        onClose={() => setCropFile(null)}
        onCropped={handleCropped}
      />

      {/* 라이브러리 모달(M19.4) — 선택 콜백 모드(onSelect). 본문 삽입/삭제 액션 비노출. */}
      <LibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        lib={lib}
        initialTab="all"
        onRequestUpload={() => {
          // 라이브러리에서 신규 업로드 요청 시 모달 닫고 파일 선택(크롭 경로 재사용).
          setLibraryOpen(false);
          inputRef.current?.click();
        }}
        onRequestDelete={() => {}}
        onSelect={handleLibrarySelect}
      />
    </>
  );
}
