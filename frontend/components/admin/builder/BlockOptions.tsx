/*
 * 블록 옵션 폼 (T7.10). 레퍼런스 home-builder.js editor() 이식 — type 별 입력 행을 렌더한다.
 *
 * 모든 변경은 onChange(부분 opts 패치)로 상위에 전달한다(상위가 dirty·미리보기 갱신).
 * 카테고리는 실제 목록(props.categories, slug)으로 채운다 — feed/grid/category 의 category opts.
 * ad 이미지 업로드는 uploadImage(adminFetch multipart)로 URL 을 받아 opts.image 에 저장한다.
 * 값 제약(enum·범위)은 백엔드 권위지만 폼 단계에서 클램프/선택지 제한해 422 를 사전 차단한다.
 */
"use client";

import { useRef, useState } from "react";
import { Segment, Select, useToast } from "@/components/admin";
import { uploadImage } from "@/lib/admin/upload";
import { AdminApiError } from "@/lib/admin/client";
import type { AdminHomeBlock } from "@/lib/admin/home-layout";
import type { AdminCategory } from "@/lib/admin/categories";
import {
  SORT_LABELS,
  POST_TYPE_LABELS,
  HERO_SOURCE_LABELS,
  AD_FORMAT_LABELS,
  POST_LIST_DISPLAY_LABELS,
  COLS_VALUES,
  COUNT_MAX_FEED,
  COUNT_MAX_RANKING,
} from "./catalog";
import styles from "./builder.module.css";

interface Props {
  block: AdminHomeBlock;
  categories: AdminCategory[];
  /** opts 부분 패치 — 상위가 병합 + dirty/미리보기 갱신. */
  onChange: (patch: Record<string, unknown>) => void;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const numOr = (v: unknown, d: number): number =>
  typeof v === "number" && Number.isFinite(v)
    ? v
    : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))
      ? Number(v)
      : d;

function Row({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={`${styles.optRow}${full ? ` ${styles.optRowFull}` : ""}`}>
      <span className={styles.optLabel}>{label}</span>
      <div className={styles.optControl}>{children}</div>
    </div>
  );
}

function selectOptions(map: Record<string, string>) {
  return Object.entries(map).map(([value, label]) => ({ value, label }));
}

export function BlockOptions({ block, categories, onChange }: Props) {
  const o = block.opts;
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const catOptions = [
    { value: "", label: "전체" },
    ...categories.map((c) => ({ value: c.slug, label: c.name })),
  ];

  const clampCount = (raw: string, max: number): number => {
    const n = Math.trunc(Number(raw));
    if (!Number.isFinite(n)) return 1;
    return Math.max(1, Math.min(max, n));
  };

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImage(file, { alt: str(o.alt), usage: "cover_og" });
      onChange({ image: res.url });
      toast("이미지를 업로드했습니다");
    } catch (e) {
      const msg = e instanceof AdminApiError ? e.message : "이미지 업로드에 실패했습니다";
      toast(msg, "err");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const title =
    block.type !== "ad" ? (
      <Row label="제목">
        <input
          className="input"
          value={str(o.title)}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </Row>
    ) : null;

  return (
    <div className={styles.optForm}>
      {title}

      {block.type === "hero" && (
        <>
          <Row label="기사 선택">
            <Select
              value={str(o.source) || "auto"}
              options={selectOptions(HERO_SOURCE_LABELS)}
              onChange={(e) => onChange({ source: e.target.value })}
            />
          </Row>
          {str(o.source) === "manual" && (
            <Row label="대상 글 ID">
              <input
                className="input"
                type="number"
                min={1}
                value={typeof o.postId === "number" ? o.postId : ""}
                placeholder="히어로에 노출할 글의 ID"
                onChange={(e) => {
                  const n = Math.trunc(Number(e.target.value));
                  onChange({
                    postId:
                      e.target.value !== "" && Number.isFinite(n) && n > 0 ? n : undefined,
                  });
                }}
              />
            </Row>
          )}
        </>
      )}

      {(block.type === "feed" || block.type === "grid") && (
        <>
          <Row label="정렬">
            <Select
              value={str(o.sort) || (block.type === "feed" ? "latest" : "popular")}
              options={selectOptions(SORT_LABELS)}
              onChange={(e) => onChange({ sort: e.target.value })}
            />
          </Row>
          <Row label="카테고리">
            <Select
              value={str(o.category)}
              options={catOptions}
              onChange={(e) => onChange({ category: e.target.value || undefined })}
            />
          </Row>
          <Row label="글 종류">
            <Select
              value={str(o.postType) || "all"}
              options={selectOptions(POST_TYPE_LABELS)}
              onChange={(e) => onChange({ postType: e.target.value })}
            />
          </Row>
        </>
      )}

      {block.type === "category" && (
        <Row label="카테고리">
          <Select
            value={str(o.category)}
            options={catOptions}
            onChange={(e) => onChange({ category: e.target.value || undefined })}
          />
        </Row>
      )}

      {(block.type === "feed" ||
        block.type === "grid" ||
        block.type === "category" ||
        block.type === "ranking") && (
        <Row label="개수">
          <input
            className="input"
            type="number"
            min={1}
            max={block.type === "ranking" ? COUNT_MAX_RANKING : COUNT_MAX_FEED}
            value={numOr(o.count, block.type === "ranking" ? 5 : block.type === "feed" ? 5 : block.type === "grid" ? 6 : 4)}
            onChange={(e) =>
              onChange({
                count: clampCount(
                  e.target.value,
                  block.type === "ranking" ? COUNT_MAX_RANKING : COUNT_MAX_FEED,
                ),
              })
            }
          />
        </Row>
      )}

      {(block.type === "grid" || block.type === "category") && (
        <Row label="열 수">
          <Segment
            value={String(numOr(o.cols, block.type === "grid" ? 3 : 2))}
            options={COLS_VALUES.map((n) => ({ value: String(n), label: `${n}열` }))}
            onChange={(v) => onChange({ cols: Number(v) })}
          />
        </Row>
      )}

      {block.type === "feed" && (
        <Row label="인피드 광고">
          <button
            type="button"
            className={`switch${o.inAd ? " on" : ""}`}
            aria-pressed={o.inAd === true}
            aria-label="인피드 광고 표시"
            onClick={() => onChange({ inAd: !o.inAd })}
          />
        </Row>
      )}

      {block.type === "ad" && (
        <>
          <div className={styles.optNote}>
            애드센스 자동 광고는 사이트 전역에 자동으로 붙습니다. 이 블록은 <b>직접 판매(문의받은)
            배너</b>를 게재하는 자리입니다.
          </div>
          <Row label="형식·크기">
            <Select
              value={str(o.format) || "inarticle"}
              options={selectOptions(AD_FORMAT_LABELS)}
              onChange={(e) => onChange({ format: e.target.value })}
            />
          </Row>
          <Row label="광고 이미지" full>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void onPickImage(e.target.files?.[0])}
            />
            {str(o.image) ? (
              <div className={styles.adImg}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={str(o.image)} alt="" />
                <div className={styles.adImgTools}>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    변경
                  </button>
                  <button
                    type="button"
                    className="btn sm danger-ghost"
                    onClick={() => onChange({ image: "" })}
                  >
                    제거
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={`dropzone ${styles.adDz}`}
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <div className="dz-main">
                  {uploading ? "업로드 중…" : "배너 이미지 업로드"}
                </div>
                <div className="dz-sub">
                  클릭하여 선택 · {AD_FORMAT_LABELS[str(o.format)] ?? ""} 권장
                </div>
              </button>
            )}
          </Row>
          <Row label="광고주">
            <input
              className="input"
              value={str(o.advertiser)}
              placeholder="예: 현대모비스"
              onChange={(e) => onChange({ advertiser: e.target.value })}
            />
          </Row>
          <Row label="연결 링크">
            <input
              className="input"
              value={str(o.href)}
              placeholder="https://"
              onChange={(e) => onChange({ href: e.target.value })}
            />
          </Row>
          <Row label="대체 텍스트">
            <input
              className="input"
              value={str(o.alt)}
              placeholder="광고 설명(접근성)"
              onChange={(e) => onChange({ alt: e.target.value })}
            />
          </Row>
          <Row label="게재 시작">
            <input
              className="input"
              type="date"
              value={str(o.start)}
              onChange={(e) => onChange({ start: e.target.value })}
            />
          </Row>
          <Row label="게재 종료">
            <input
              className="input"
              type="date"
              value={str(o.end)}
              onChange={(e) => onChange({ end: e.target.value })}
            />
          </Row>
          <Row label="새 탭으로">
            <button
              type="button"
              className={`switch${o.newtab !== false ? " on" : ""}`}
              aria-pressed={o.newtab !== false}
              aria-label="새 탭으로 열기"
              onClick={() => onChange({ newtab: o.newtab === false })}
            />
          </Row>
          <Row label="nofollow">
            <button
              type="button"
              className={`switch${o.nofollow !== false ? " on" : ""}`}
              aria-pressed={o.nofollow !== false}
              aria-label="nofollow 적용"
              onClick={() => onChange({ nofollow: o.nofollow === false })}
            />
          </Row>
          <div className={styles.optNote}>
            유료·제휴 링크는 <code>rel=&quot;sponsored nofollow&quot;</code> 적용이 검색엔진 정책에
            맞습니다. 신뢰할 수 있는 제휴처에 <b>백링크를 넘기려면 끄세요.</b>
          </div>
        </>
      )}

      {block.type === "postList" && (
        <Row label="표시 방식">
          <Select
            value={str(o.display) || "list"}
            options={selectOptions(POST_LIST_DISPLAY_LABELS)}
            onChange={(e) => onChange({ display: e.target.value })}
          />
        </Row>
      )}

      {block.type === "newsletter" && (
        <Row label="설명">
          <input
            className="input"
            value={str(o.desc)}
            placeholder="매주 핵심 소식을 메일함으로"
            onChange={(e) => onChange({ desc: e.target.value })}
          />
        </Row>
      )}
    </div>
  );
}
