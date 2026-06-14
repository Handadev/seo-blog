/*
 * 미디어 설정 탭 (M11) — 사이트 기본 이미지 저장 포맷.
 * 본문 에디터 업로드 시 개별 override 가 없으면 이 값을 서버가 적용한다.
 *
 * 레퍼런스 doc/reference/admin/editor.html L393~402 "저장 포맷 (개별 override)" 세그먼트.
 * 저장: 부모(settings/page.tsx)가 PUT /api/admin/settings 로 보낸다(부분 갱신).
 * 커버 ImagePicker 는 webp 고정 — 이 탭과 무관.
 */
"use client";

/** 미디어 폼 상태 — 부모 FormState.mediaDefaultFormat 과 1:1 대응. */
export interface MediaConfig {
  /** 사이트 기본 이미지 저장 포맷. */
  mediaDefaultFormat: "webp" | "avif";
}

interface MediaTabProps {
  value: MediaConfig;
  onChange: (patch: Partial<MediaConfig>) => void;
}

export function MediaTab({ value, onChange }: MediaTabProps) {
  return (
    <div className="card card-pad" style={{ maxWidth: 520 }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>미디어</div>
        <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
          본문 에디터에서 이미지를 업로드할 때 적용할 기본 저장 포맷을 설정합니다.
          개별 업로드 시 모달에서 override 할 수 있습니다.
        </div>
      </div>

      <div className="field">
        <label className="label" htmlFor="media-default-format">
          기본 저장 포맷
        </label>
        <select
          id="media-default-format"
          className="select"
          value={value.mediaDefaultFormat}
          onChange={(e) =>
            onChange({ mediaDefaultFormat: e.target.value as "webp" | "avif" })
          }
          aria-label="기본 저장 포맷"
        >
          <option value="webp">WebP</option>
          <option value="avif">AVIF</option>
        </select>
        <p className="hint">
          WebP 는 호환성이 넓고, AVIF 는 압축률이 더 높습니다. 투명 PNG·애니메이션 GIF
          등 예외 포맷은 업로드 시 개별 override 를 사용하세요.
        </p>
      </div>
    </div>
  );
}
