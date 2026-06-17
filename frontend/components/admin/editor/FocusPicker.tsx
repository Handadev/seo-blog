/*
 * 커버 포커스 지점 피커 (M21.3 — 결정 B: 복사본 없이 좌표만 저장).
 *
 * 이미 지정된 커버 이미지 위에 점(focal point)을 드래그/클릭해 포커스 지점(x%, y%)을
 * 정한다. 새 이미지를 굽지 않고 좌표만 form(coverFocusX/Y)에 저장 → 공개 렌더가
 * object-position 으로 적용해 16:9·4:3 등 다비율에서 잘림 위치를 제어한다(NULL=중앙 50/50).
 *
 * "변경(업로드)"의 실제 크롭(CoverCropModal)과 별개 — 이건 라이브러리 선택분의 좌표 보정용.
 * CSS 는 이 워커 소유가 아니므로 inline style 로만 구성한다(admin.css 미변경).
 */
"use client";

import { useCallback, useRef } from "react";

/** 0~100 정수로 클램프. */
function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function FocusPicker({
  url,
  alt,
  focusX,
  focusY,
  onChange,
}: {
  /** 커버 이미지 URL. */
  url: string;
  alt: string;
  /** 현재 포커스 X(0~100), null=중앙 50. */
  focusX: number | null;
  /** 현재 포커스 Y(0~100), null=중앙 50. */
  focusY: number | null;
  /** 포커스 변경 — 항상 0~100 정수 한 쌍. */
  onChange: (x: number, y: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const x = focusX ?? 50;
  const y = focusY ?? 50;

  // 포인터 위치 → 박스 내 백분율 좌표로 변환 후 콜백.
  const applyFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const box = boxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const px = ((clientX - rect.left) / rect.width) * 100;
      const py = ((clientY - rect.top) / rect.height) * 100;
      onChange(clampPct(px), clampPct(py));
    },
    [onChange],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    applyFromPointer(e.clientX, e.clientY);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    applyFromPointer(e.clientX, e.clientY);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    draggingRef.current = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* capture 미보유 시 무시 */
    }
  };

  // 키보드 접근성 — 화살표로 1%씩 이동(Shift 5%).
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    let nx = x;
    let ny = y;
    switch (e.key) {
      case "ArrowLeft":
        nx -= step;
        break;
      case "ArrowRight":
        nx += step;
        break;
      case "ArrowUp":
        ny -= step;
        break;
      case "ArrowDown":
        ny += step;
        break;
      default:
        return;
    }
    e.preventDefault();
    onChange(clampPct(nx), clampPct(ny));
  };

  if (!url) return null;

  return (
    <div className="field" style={{ marginBottom: 12 }}>
      <label className="label">포커스 지점</label>
      <div
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        role="application"
        tabIndex={0}
        aria-label={`커버 포커스 지점 — 드래그 또는 화살표로 이동 (가로 ${x}%, 세로 ${y}%)`}
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "16 / 9",
          overflow: "hidden",
          borderRadius: "var(--radius-sm, 8px)",
          background: "var(--surface-2, #0e1116)",
          cursor: "crosshair",
          touchAction: "none",
          userSelect: "none",
        }}
      >
        {/* 커버 미리보기 — 외부/오리진 변동 이미지라 next/image 비대상 의도적 img. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt || "커버 포커스 미리보기"}
          draggable={false}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: `${x}% ${y}%`,
            pointerEvents: "none",
          }}
        />
        {/* 포커스 마커 — 중심을 좌표에 정렬. */}
        <div
          style={{
            position: "absolute",
            left: `${x}%`,
            top: `${y}%`,
            transform: "translate(-50%, -50%)",
            width: 22,
            height: 22,
            borderRadius: "50%",
            border: "2px solid #fff",
            boxShadow: "0 0 0 2px rgba(0,0,0,.5), inset 0 0 0 2px rgba(0,0,0,.35)",
            pointerEvents: "none",
          }}
        />
      </div>
      <p className="hint">
        이미지 위를 드래그해 카드/히어로에서 중심으로 보일 지점을 정하세요. 비율이 다른 작은
        카드에서 이 지점을 기준으로 잘립니다.
      </p>
    </div>
  );
}
