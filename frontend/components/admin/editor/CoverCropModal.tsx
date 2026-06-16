/*
 * 커버/OG 업로드 크롭 모달 (M19.7 — #4 커버 잘림 대응).
 *
 * 외부 라이브러리 없이 canvas 기반 간단 크롭. 고정 비율 크롭 프레임 위에서 이미지를
 * 팬(드래그)·줌(슬라이더)해 프레임에 맞추는 방식(react-easy-crop 류 UX 직접 구현).
 * 확정 시 프레임 영역만 canvas 로 추출해 Blob(원본 포맷 유지, 기본 jpeg) 으로 반환한다.
 * 업로드는 호출부(ImagePicker)가 기존 uploadImage(usage:cover_og) 로 수행한다.
 *
 * 좌표 모델: 크롭 프레임은 모달 내 고정 박스(BOX_W × BOX_W/ratio). 이미지는 그 위에
 * "cover" 로 깔리되, scale(줌)·offset(팬)으로 위치를 조정한다. 추출 시 프레임에 보이는
 * 영역을 원본 픽셀 좌표로 역산해 그린다(디바이스 픽셀 충실도 위해 출력 폭을 프레임 표시
 * 폭의 정수배로 제한하지 않고 원본 해상도를 따른다).
 *
 * CSS 는 이 워커 소유가 아니므로 inline style 로만 구성한다(admin.css 미변경).
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/admin";

/** 크롭 프레임 표시 폭(px). 비율은 ratio 로 분기. */
const BOX_W = 420;
const MIN_SCALE = 1;
const MAX_SCALE = 4;

export interface CoverCropModalProps {
  /** 크롭 대상(선택된 원본 파일). null 이면 닫힘. */
  file: File | null;
  /** 크롭 프레임 가로:세로 비율(커버 16:9 ≈ 1.7778, OG 1200×630 ≈ 1.9048). */
  ratio: number;
  onClose: () => void;
  /** 확정 — 크롭 결과 Blob(파일명·타입 보존 시도). */
  onCropped: (blob: Blob, suggestedName: string) => void;
}

export function CoverCropModal({ file, ratio, onClose, onCropped }: CoverCropModalProps) {
  return file ? (
    <CropInner file={file} ratio={ratio} onClose={onClose} onCropped={onCropped} />
  ) : null;
}

function CropInner({
  file,
  ratio,
  onClose,
  onCropped,
}: {
  file: File;
  ratio: number;
  onClose: () => void;
  onCropped: (blob: Blob, suggestedName: string) => void;
}) {
  const boxH = Math.round(BOX_W / ratio);

  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [scale, setScale] = useState(1);
  // offset = 이미지 중심을 프레임 중심에서 얼마나 이동했는지(표시 px).
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  // object URL 은 render(img src)에서 읽으므로 ref 가 아닌 state 로 보관(react-hooks/refs).
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // 원본 이미지 로드. state 설정은 onload(비동기 콜백) 안에서 — effect 본문 동기 setState
  // 회피(react-hooks/set-state-in-effect). url 은 클로저로 잡아 cleanup 에서 revoke.
  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setImg(image);
      setObjectUrl(url);
    };
    image.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // "cover" 기준 베이스 스케일 — 이미지를 프레임에 꽉 채우는 최소 배율(표시 px ↔ 원본 px).
  const base = useMemo(() => {
    if (!img) return null;
    const coverScale = Math.max(BOX_W / img.naturalWidth, boxH / img.naturalHeight);
    return { coverScale };
  }, [img, boxH]);

  // 팬 경계 — 프레임 밖으로 빈 공간이 보이지 않도록 offset 을 클램프.
  const clampOffset = useCallback(
    (o: { x: number; y: number }, s: number) => {
      if (!img || !base) return o;
      const dispW = img.naturalWidth * base.coverScale * s;
      const dispH = img.naturalHeight * base.coverScale * s;
      const maxX = Math.max(0, (dispW - BOX_W) / 2);
      const maxY = Math.max(0, (dispH - boxH) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, o.x)),
        y: Math.min(maxY, Math.max(-maxY, o.y)),
      };
    },
    [img, base, boxH],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const next = { x: d.ox + (e.clientX - d.x), y: d.oy + (e.clientY - d.y) };
    setOffset(clampOffset(next, scale));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* capture 미보유 시 무시 */
    }
  };

  // 확정 — 프레임에 보이는 영역을 원본 픽셀 좌표로 역산해 canvas 에 그린 뒤 Blob.
  const confirm = useCallback(() => {
    if (!img || !base) return;
    const s = base.coverScale * scale; // 표시 px = 원본 px * s
    // 프레임 중심에 대응하는 원본 좌표(중앙 정렬 + offset 역산).
    const cx = img.naturalWidth / 2 - offset.x / s;
    const cy = img.naturalHeight / 2 - offset.y / s;
    const srcW = BOX_W / s;
    const srcH = boxH / s;
    // 원본 경계로 클램프 — 최대 팬 시 float 오차로 인한 1px 슬리버(투명 가장자리) 방지.
    const sx = Math.max(0, Math.min(img.naturalWidth - srcW, cx - srcW / 2));
    const sy = Math.max(0, Math.min(img.naturalHeight - srcH, cy - srcH / 2));

    // 출력 해상도 — 원본 충실도 유지(프레임 비율로 srcW×srcH 그대로 사용, 정수 반올림).
    const outW = Math.round(srcW);
    const outH = Math.round(srcH);
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, srcW, srcH, 0, 0, outW, outH);

    // 출력 포맷 — 원본이 png 면 png(투명 보존), 그 외 jpeg(용량). 백엔드가 다시 webp 변환.
    const isPng = file.type === "image/png";
    const mime = isPng ? "image/png" : "image/jpeg";
    setBusy(true);
    canvas.toBlob(
      (blob) => {
        setBusy(false);
        if (!blob) return;
        const dot = file.name.lastIndexOf(".");
        const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
        const ext = isPng ? "png" : "jpg";
        onCropped(blob, `${stem}-crop.${ext}`);
      },
      mime,
      isPng ? undefined : 0.92,
    );
  }, [img, base, scale, offset, boxH, file, onCropped]);

  // 이미지 표시 크기(현재 줌).
  const dispStyle = useMemo(() => {
    if (!img || !base) return undefined;
    const w = img.naturalWidth * base.coverScale * scale;
    const h = img.naturalHeight * base.coverScale * scale;
    return {
      width: `${w}px`,
      height: `${h}px`,
      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
    } as React.CSSProperties;
  }, [img, base, scale, offset]);

  return (
    <Modal
      open
      onClose={onClose}
      title="커버 이미지 자르기"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            취소
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={confirm}
            disabled={!img || busy}
          >
            {busy ? "처리 중…" : "자르고 업로드"}
          </button>
        </>
      }
    >
      <p className="hint" style={{ marginTop: 0 }}>
        이미지를 드래그해 위치를 맞추고, 슬라이더로 확대/축소하세요. 프레임 영역이 커버로
        저장됩니다.
      </p>
      <div
        style={{
          position: "relative",
          width: BOX_W,
          height: boxH,
          maxWidth: "100%",
          margin: "0 auto 16px",
          overflow: "hidden",
          borderRadius: 10,
          background: "var(--surface-2, #0e1116)",
          touchAction: "none",
          cursor: img ? "grab" : "default",
        }}
        onPointerDown={img ? onPointerDown : undefined}
        onPointerMove={img ? onPointerMove : undefined}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="application"
        aria-label="크롭 영역 — 드래그로 이동"
      >
        {img && dispStyle && objectUrl && (
          // 크롭 미리보기 — 원본(오리진 무관 blob). next/image 비대상 의도적 img.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={objectUrl}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              userSelect: "none",
              pointerEvents: "none",
              maxWidth: "none",
              ...dispStyle,
            }}
          />
        )}
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label">확대 / 축소</label>
        <input
          type="range"
          min={MIN_SCALE}
          max={MAX_SCALE}
          step={0.01}
          value={scale}
          onChange={(e) => {
            // 줌 변경 시 offset 을 즉시 재클램프(set-state-in-effect 회피 — 이벤트에서 처리).
            const s = Number(e.target.value);
            setScale(s);
            setOffset((o) => clampOffset(o, s));
          }}
          style={{ width: "100%" }}
          aria-label="확대 축소"
          disabled={!img}
        />
      </div>
    </Modal>
  );
}
