/*
 * 우측 설정·SEO 패널 (M6 — T6.20, screen-spec §5.4.3).
 *
 * SettingsPanel: 발행 상태(seg)·예약 일시(datetime-local KST)·카테고리(필수)·태그·커버+alt + slug.
 * SeoPanel: 메타 제목/설명(카운터)·OG 이미지·canonical·색인 스위치·SERP 실시간 미리보기.
 *
 * 둘 다 controlled — PostFormState 의 슬라이스를 patch 콜백으로 갱신한다.
 */
"use client";

import { useEffect, useId, useState } from "react";
import type { CategoryDto } from "@/lib/types";
import { Segment, Select, useAuth } from "@/components/admin";
import type { PostFormState } from "./form-types";
import { Panel } from "./Panel";
import { SlugField } from "./SlugField";
import { TagInput } from "./TagInput";
import { ImagePicker } from "./ImagePicker";
import { IconLink as IconLinkSvg, IconImage as IconImageSvg } from "./editor-icons";

type Patch = (patch: Partial<PostFormState>) => void;

// ── 발행 설정 ─────────────────────────────────────────────────
export function SettingsPanel({
  form,
  patch,
  onSlugChange,
  categories,
  excludeId,
}: {
  form: PostFormState;
  patch: Patch;
  /** slug 전용 변경 — 사용자 수동 편집 표시(제목 자동생성 잠금)를 상위가 처리. */
  onSlugChange: (slug: string) => void;
  categories: CategoryDto[];
  excludeId?: number;
}) {
  // 작성자명 콤보박스 제안 = 로그인 본인의 필명 목록(M25). AuthProvider 가 마운트 시
  // GET /api/admin/me 로 로드해 둔 사용자 정보를 그대로 쓴다(중복 fetch 없음).
  const { user: me } = useAuth();
  const penNames = me?.penNames ?? [];
  const penNameListId = useId();

  return (
    <>
      <Panel title="발행 설정" defaultOpen>
        <div className="field">
          <label className="label">상태</label>
          <Segment
            value={form.status}
            onChange={(v) => patch({ status: v })}
            accent
            options={[
              { value: "PUBLISHED", label: "발행" },
              { value: "DRAFT", label: "임시저장" },
            ]}
          />
        </div>

        <div className="field">
          <label className="label">
            예약 발행 일시 <span className="faint" style={{ fontWeight: 500 }}>(KST)</span>
          </label>
          <input
            className="input"
            type="datetime-local"
            value={form.schedule}
            onChange={(e) => patch({ schedule: e.target.value })}
          />
          <p className="hint">미래 시각으로 설정하면 해당 시각에 자동 발행됩니다.</p>
        </div>

        <div className="field">
          <label className="label">카테고리 <span className="req">*</span></label>
          <Select
            value={form.categoryId != null ? String(form.categoryId) : ""}
            onChange={(e) =>
              patch({ categoryId: e.target.value ? Number(e.target.value) : null })
            }
            options={[
              { value: "", label: "카테고리 선택…" },
              ...categories.map((c) => ({ value: String(c.id), label: c.name })),
            ]}
          />
        </div>

        <div className="field">
          <label className="label">
            태그 <span className="faint" style={{ fontWeight: 500 }}>(Enter로 추가)</span>
          </label>
          <TagInput tags={form.tags} onChange={(tags) => patch({ tags })} />
        </div>

        <div className="field">
          <label className="label">
            이 글 작성자명 <span className="faint" style={{ fontWeight: 500 }}>(선택)</span>
          </label>
          <input
            className="input"
            maxLength={60}
            placeholder="미입력 시 계정 표시 이름 사용"
            value={form.authorName}
            onChange={(e) => patch({ authorName: e.target.value })}
            // 본인 필명 목록을 제안(선택)하되 자유 입력도 그대로 허용(datalist 기본 동작).
            list={penNames.length > 0 ? penNameListId : undefined}
          />
          {penNames.length > 0 && (
            <datalist id={penNameListId}>
              {penNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}
          <p className="hint">이 글에만 적용되는 작성자명입니다. 비우면 계정 이름으로 표시됩니다.</p>
        </div>

        <SlugField slug={form.slug} onChange={onSlugChange} excludeId={excludeId} />
      </Panel>

      <Panel title="커버 이미지" icon={<IconImageSvg width={17} height={17} />} defaultOpen>
        <ImagePicker
          url={form.coverImage}
          alt={form.coverImageAlt}
          // 새 커버(업로드/라이브러리 선택) 시 포커스 지점은 중앙으로 초기화(이전 좌표 무의미).
          onUploaded={(url) =>
            patch({ coverImage: url, coverFocusX: null, coverFocusY: null })
          }
          focus={{
            x: form.coverFocusX,
            y: form.coverFocusY,
            onChange: (x, y) => patch({ coverFocusX: x, coverFocusY: y }),
          }}
        />
        <p className="hint" style={{ marginTop: -2 }}>
          권장 1600×900 (16:9). 더 커도 됩니다(장축 1600px로 축소). 작은 카드에서는 4:3으로
          위·아래가 잘릴 수 있어요.
        </p>
        <div className="field">
          <label className="label">대체 텍스트 (alt)</label>
          <input
            className="input"
            placeholder="이미지를 설명하는 문구"
            value={form.coverImageAlt}
            onChange={(e) => patch({ coverImageAlt: e.target.value })}
          />
          <p className="hint">미지정 시 제목을 alt로 사용합니다.</p>
        </div>
      </Panel>
    </>
  );
}

// ── SEO 설정 ──────────────────────────────────────────────────
export function SeoPanel({ form, patch }: { form: PostFormState; patch: Patch }) {
  // SERP 미리보기 — 메타값 폴백(미입력 시 title/dek).
  const serpTitle = form.metaTitle || form.title || "제목";
  const serpDesc = form.metaDescription || form.dek || "설명이 여기에 표시됩니다.";
  // SITE_URL 은 서버 전용 런타임 변수라 클라에서 못 읽는다. admin 은 그 브랜드 도메인에서
  // 열리므로 현재 호스트로 SERP 미리보기를 만든다(마운트 후 채워 hydration mismatch 회피).
  const [host, setHost] = useState("");
  useEffect(() => setHost(window.location.host), []);
  const serpUrl = `${host} › posts › ${form.slug || "slug"}`;

  return (
    <Panel title="SEO 설정" icon={<IconLinkSvg width={17} height={17} />}>
      <div className="field">
        <label className="label">
          메타 제목 <span className="count">{form.metaTitle.length}/60</span>
        </label>
        <input
          className="input"
          maxLength={60}
          value={form.metaTitle}
          onChange={(e) => patch({ metaTitle: e.target.value })}
          placeholder={form.title || "미입력 시 제목 사용"}
        />
      </div>

      <div className="field">
        <label className="label">
          메타 설명 <span className="count">{form.metaDescription.length}/160</span>
        </label>
        <textarea
          className="textarea"
          maxLength={160}
          style={{ minHeight: 64 }}
          value={form.metaDescription}
          onChange={(e) => patch({ metaDescription: e.target.value })}
          placeholder="미입력 시 발췌(dek) 사용"
        />
      </div>

      <div className="field">
        <label className="label">OG 이미지</label>
        <ImagePicker
          url={form.ogImage}
          alt={form.metaTitle || form.title}
          onUploaded={(url) => patch({ ogImage: url })}
          cropRatio={1200 / 630}
        />
        <p className="hint">미입력 시 커버 이미지를 사용합니다. 권장 1200×630.</p>
      </div>

      <div className="field">
        <label className="label">Canonical URL</label>
        <input
          className="input mono"
          style={{ fontSize: "12.5px" }}
          placeholder="보통 비워둡니다"
          value={form.canonicalUrl}
          onChange={(e) => patch({ canonicalUrl: e.target.value })}
        />
      </div>

      <div className="switch-row field">
        <span className="label" style={{ margin: 0 }}>검색엔진 색인 (robots_index)</span>
        <button
          type="button"
          className={`switch${form.robotsIndex ? " on" : ""}`}
          role="switch"
          aria-checked={form.robotsIndex}
          aria-label="검색엔진 색인"
          onClick={() => patch({ robotsIndex: !form.robotsIndex })}
        />
      </div>

      <div className="field">
        <label className="label">검색결과 미리보기</label>
        <div className="serp">
          <div className="url">{serpUrl}</div>
          <div className="title">{serpTitle}</div>
          <div className="desc">{serpDesc}</div>
        </div>
      </div>
    </Panel>
  );
}
