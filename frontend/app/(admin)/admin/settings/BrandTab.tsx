/*
 * 브랜드 설정 탭 (M9.1) — 사이트명(ko 필수·en 선택)·로고(모노그램/이미지)·파비콘.
 * 레퍼런스 doc/reference/admin/settings.html 브랜드 탭 + branding-settings.js·admin.js(genFavicon) 이식.
 *
 * 차이: localStorage 폐기 → 부모(settings/page.tsx)가 PUT /api/admin/settings 로 저장.
 * 이미지(로고·파비콘)는 base64 대신 uploadImage(M6) 로 업로드해 URL 만 보관(api-spec §5).
 * 모노그램 파비콘은 클라이언트 canvas 로 생성해 다운로드(서버 저장 없음 — faviconUrl 우선·폴백 모노그램).
 */
"use client";

import { useRef, useState } from "react";
import { useToast, IconPlus } from "@/components/admin";
import { uploadImage } from "@/lib/admin/upload";
import { AdminApiError } from "@/lib/admin";
import type { BrandingConfig, SocialLinks } from "@/lib/admin/settings";

/** 소셜 채널 입력 순서·라벨·placeholder (M25). key 는 SocialLinks 필드명. */
const SOCIAL_FIELDS: { key: keyof SocialLinks; label: string; placeholder: string }[] = [
  { key: "x", label: "X (트위터)", placeholder: "https://x.com/계정" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@채널" },
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/계정" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/페이지" },
  { key: "threads", label: "Threads", placeholder: "https://threads.net/@계정" },
  { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@계정" },
  { key: "naverBlog", label: "네이버 블로그", placeholder: "https://blog.naver.com/아이디" },
  { key: "kakaoChannel", label: "카카오톡 채널", placeholder: "https://pf.kakao.com/_채널" },
];

/** 모든 채널 null 인 기본 소셜 객체 — onChange 병합 시 누락 키를 채워 타입 완전성 유지. */
const EMPTY_SOCIAL_LINKS: SocialLinks = {
  x: null,
  youtube: null,
  instagram: null,
  facebook: null,
  threads: null,
  tiktok: null,
  naverBlog: null,
  kakaoChannel: null,
};

/** 모노그램 → 정사각 PNG dataURL(canvas). 파비콘 다운로드·미리보기용. admin.js genFavicon 이식. */
function genFavicon(branding: BrandingConfig, size = 128): string {
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  // 배경 — 브랜드 강조색 대용으로 진한 단색(라이트/다크 무관 가독성).
  ctx.fillStyle = "#111418";
  ctx.fillRect(0, 0, size, size);
  const text = (branding.monogram || "W").slice(0, 2).toUpperCase();
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${Math.round(size * (text.length > 1 ? 0.48 : 0.62))}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, size / 2, size / 2 + size * 0.04);
  return canvas.toDataURL("image/png");
}

function download(src: string, name: string) {
  const a = document.createElement("a");
  a.href = src;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

interface BrandTabProps {
  value: BrandingConfig;
  onChange: (patch: Partial<BrandingConfig>) => void;
}

export function BrandTab({ value, onChange }: BrandTabProps) {
  const { toast } = useToast();
  const logoFileRef = useRef<HTMLInputElement>(null);
  const favFileRef = useRef<HTMLInputElement>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFav, setUploadingFav] = useState(false);
  const [dragging, setDragging] = useState(false);

  // 미리보기 — 이미지 로고면 업로드 URL, 아니면 모노그램.
  const useImage = value.logoMode === "image" && !!value.logoUrl;
  // 파비콘 미리보기 — 업로드본 우선, 없으면 모노그램 canvas 생성.
  const favPreview = value.faviconUrl || genFavicon(value, 128);

  async function handleUpload(
    file: File | undefined,
    kind: "logo" | "favicon",
  ) {
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      toast("이미지 파일만 업로드할 수 있습니다", "err");
      return;
    }
    const setBusy = kind === "logo" ? setUploadingLogo : setUploadingFav;
    setBusy(true);
    try {
      const result = await uploadImage(file, {
        alt: kind === "logo" ? "사이트 로고" : "파비콘",
        usage: "cover_og",
      });
      if (kind === "logo") {
        onChange({ logoUrl: result.url, logoMode: "image" });
        toast("로고 이미지를 업로드했습니다");
      } else {
        onChange({ faviconUrl: result.url });
        toast("파비콘을 업로드했습니다");
      }
    } catch (err) {
      const msg =
        err instanceof AdminApiError ? err.message : "업로드에 실패했습니다";
      toast(msg || "업로드에 실패했습니다", "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card card-pad" style={{ maxWidth: 640 }}>
      {/* 미리보기 락업 */}
      <div className="bd-preview" style={{ marginBottom: 18 }}>
        <div className="bd-lockup flex items-center" style={{ gap: 12 }}>
          <span className={`mark${useImage ? " has-img" : ""}`} aria-hidden="true">
            {useImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img alt="logo" src={value.logoUrl ?? ""} />
            ) : (
              value.monogram || "W"
            )}
          </span>
          <span className="bd-name" style={{ fontWeight: 800, fontSize: 18 }}>
            {value.nameKo || "와우인포"}
          </span>
        </div>
        <div className="faint" style={{ fontSize: 12, marginTop: 6 }}>
          헤더·사이드바·푸터·로그인에 동일하게 적용됩니다.
        </div>
      </div>

      {/* 사이트 이름 */}
      <div className="field">
        <label className="label">
          사이트 이름 (한국어) <span className="req">*</span>
        </label>
        <input
          className="input"
          placeholder="사이트 이름"
          value={value.nameKo}
          onChange={(e) => onChange({ nameKo: e.target.value })}
          aria-label="사이트 이름(한국어)"
        />
      </div>
      <div className="field">
        <label className="label">
          사이트 이름 (English){" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input"
          placeholder="WowInfo"
          value={value.nameEn ?? ""}
          onChange={(e) => onChange({ nameEn: e.target.value || null })}
          aria-label="사이트 이름(영문)"
        />
        <p className="hint">비워두면 영문 표시 시에도 한국어 이름을 사용합니다.</p>
      </div>

      {/* 사이트 설명 (M16) — 검색 스니펫·SNS 공유 기본 설명 */}
      <div className="field">
        <label className="label">
          사이트 설명{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <textarea
          className="textarea"
          rows={2}
          maxLength={200}
          placeholder="자동차·IT 기기의 새로운 소식과 솔직한 리뷰"
          value={value.description ?? ""}
          onChange={(e) => onChange({ description: e.target.value || null })}
          aria-label="사이트 설명"
        />
        <p className="hint">
          검색 결과·SNS 공유 시 기본 설명으로 쓰입니다(글 단위 메타 설명과 별개). 권장 ~160자. 비우면 기본 문구를 사용합니다.
        </p>
      </div>

      {/* 홈 제목 문구 (M24) — 홈 <title> 접미사 "사이트명 — 태그라인". 브라우저 탭/검색결과 제목. */}
      <div className="field">
        <label className="label">
          홈 제목 문구{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input"
          maxLength={60}
          placeholder="자동차·IT 뉴스와 리뷰"
          value={value.tagline ?? ""}
          onChange={(e) => onChange({ tagline: e.target.value || null })}
          aria-label="홈 제목 문구"
        />
        <p className="hint">
          홈 화면 브라우저 탭 제목에 “사이트명 — 문구” 형태로 표시됩니다(예: 와우인포 — 자동차·IT 뉴스와 리뷰). 최대 60자, 비우면 사이트명만 표시됩니다.
        </p>
      </div>

      <div className="bd-hr" style={{ margin: "18px 0" }} />

      {/* 리뷰 메뉴 (M22) — 헤더 '리뷰' 항목 노출 토글 + 이름. 미설정 시 기본 노출·"리뷰". */}
      <div className="field">
        <label className="label">리뷰 메뉴</label>
        <label
          className="flex items-center"
          style={{ gap: 8, cursor: "pointer", marginBottom: 10 }}
        >
          <input
            type="checkbox"
            checked={value.reviewNavEnabled ?? true}
            onChange={(e) => onChange({ reviewNavEnabled: e.target.checked })}
            aria-label="헤더에 리뷰 메뉴 노출"
          />
          <span>헤더에 리뷰 메뉴를 노출합니다.</span>
        </label>
        <input
          className="input"
          maxLength={20}
          placeholder="리뷰"
          value={value.reviewNavLabel ?? ""}
          onChange={(e) => onChange({ reviewNavLabel: e.target.value })}
          aria-label="리뷰 메뉴 이름"
          disabled={!(value.reviewNavEnabled ?? true)}
        />
        <p className="hint">
          헤더 메뉴에 표시할 이름입니다(예: 체험기). 비우면 기본값 “리뷰”를 사용합니다. 최대 20자.
        </p>
      </div>

      <div className="bd-hr" style={{ margin: "18px 0" }} />

      {/* 로고 형식 */}
      <div className="field">
        <label className="label">로고 형식</label>
        <div className="seg-full" style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            className={`tab${value.logoMode === "monogram" ? " on" : ""}`}
            aria-pressed={value.logoMode === "monogram"}
            onClick={() => onChange({ logoMode: "monogram" })}
          >
            모노그램 (글자)
          </button>
          <button
            type="button"
            className={`tab${value.logoMode === "image" ? " on" : ""}`}
            aria-pressed={value.logoMode === "image"}
            onClick={() => onChange({ logoMode: "image" })}
          >
            이미지 로고
          </button>
        </div>
      </div>

      {/* 모노그램 모드 */}
      {value.logoMode === "monogram" && (
        <div className="field">
          <label className="label">로고 글자</label>
          <input
            className="input"
            maxLength={2}
            style={{ maxWidth: 120 }}
            value={value.monogram ?? ""}
            onChange={(e) =>
              onChange({ monogram: e.target.value.trim() || "W" })
            }
            aria-label="로고 글자(1~2자)"
          />
          <div className="bd-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                download(genFavicon(value, 256), "favicon.png");
                toast("모노그램 파비콘(256px)을 내려받았습니다");
              }}
            >
              파비콘으로 다운로드 (.png)
            </button>
          </div>
        </div>
      )}

      {/* 이미지 로고 모드 */}
      {value.logoMode === "image" && (
        <div className="field">
          <div
            className={`dropzone${dragging ? " drag" : ""}`}
            onClick={() => logoFileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleUpload(e.dataTransfer.files[0], "logo");
            }}
            role="button"
            tabIndex={0}
            style={{ cursor: "pointer" }}
          >
            <IconPlus />
            <span>
              {uploadingLogo
                ? "업로드 중…"
                : "이미지를 드래그하거나 클릭해 업로드 (권장 512×512px PNG)"}
            </span>
          </div>
          <input
            ref={logoFileRef}
            type="file"
            accept="image/png,image/svg+xml,image/webp,image/jpeg"
            hidden
            onChange={(e) => {
              void handleUpload(e.target.files?.[0], "logo");
              e.target.value = "";
            }}
          />
          {value.logoUrl && (
            <div
              className="bd-current flex items-center"
              style={{ gap: 10, marginTop: 10 }}
            >
              <span className="thumb mark has-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="현재 로고" src={value.logoUrl} />
              </span>
              <button
                type="button"
                className="btn sm bare"
                onClick={() => onChange({ logoUrl: null })}
              >
                제거
              </button>
            </div>
          )}
        </div>
      )}

      <div className="bd-hr" style={{ margin: "18px 0" }} />

      {/* 파비콘 */}
      <div className="field">
        <label className="label">파비콘 (Favicon)</label>
        <div className="bd-fav flex items-center" style={{ gap: 14 }}>
          <span className="fav-prev mark has-img" aria-hidden="true">
            {favPreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img alt="파비콘 미리보기" src={favPreview} />
            )}
          </span>
          <div className="flex" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => favFileRef.current?.click()}
              disabled={uploadingFav}
            >
              {uploadingFav ? "업로드 중…" : "이미지 업로드"}
            </button>
            <input
              ref={favFileRef}
              type="file"
              accept="image/png,image/x-icon,image/svg+xml,image/webp"
              hidden
              onChange={(e) => {
                void handleUpload(e.target.files?.[0], "favicon");
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                if (!favPreview) return;
                download(favPreview, "favicon.png");
                toast("파비콘을 내려받았습니다");
              }}
            >
              현재 파비콘 다운로드
            </button>
            {value.faviconUrl && (
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  onChange({ faviconUrl: null });
                  toast("파비콘을 모노그램 자동 생성으로 되돌립니다");
                }}
              >
                모노그램으로 자동 생성
              </button>
            )}
          </div>
        </div>
        <p className="hint">
          이미지를 업로드하지 않으면 모노그램으로 자동 생성됩니다. 권장 512×512px PNG.
        </p>
      </div>

      <div className="bd-hr" style={{ margin: "18px 0" }} />

      {/* 소셜 채널 (M25) — 푸터 SNS 아이콘 링크. 비우면 푸터에서 해당 아이콘 숨김. */}
      <div className="field">
        <label className="label">
          소셜 채널{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <p className="hint" style={{ marginTop: 0, marginBottom: 10 }}>
          푸터에 표시할 SNS 채널 주소입니다. 비워두면 해당 아이콘은 푸터에 표시되지 않습니다. http:// 또는 https:// 로 시작하는 전체 주소를 입력하세요.
        </p>
        <div style={{ display: "grid", gap: 10 }}>
          {SOCIAL_FIELDS.map((f) => (
            <div
              key={f.key}
              style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 10, alignItems: "center" }}
            >
              <span className="label" style={{ margin: 0 }}>
                {f.label}
              </span>
              <input
                className="input"
                type="url"
                inputMode="url"
                maxLength={300}
                placeholder={f.placeholder}
                value={value.socialLinks?.[f.key] ?? ""}
                onChange={(e) =>
                  onChange({
                    socialLinks: {
                      ...EMPTY_SOCIAL_LINKS,
                      ...value.socialLinks,
                      [f.key]: e.target.value || null,
                    },
                  })
                }
                aria-label={`${f.label} 링크`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
