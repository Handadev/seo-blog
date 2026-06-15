/*
 * 미디어 설정 탭 (M11 — 사이트 기본 이미지 저장 포맷 / M14 — 미사용 미디어 정리).
 *
 * ① 저장 포맷: 본문 에디터 업로드 시 개별 override 가 없으면 이 값을 서버가 적용한다.
 *    레퍼런스 doc/reference/admin/editor.html L393~402 "저장 포맷 (개별 override)" 세그먼트.
 *    저장: 부모(settings/page.tsx)가 PUT /api/admin/settings 로 보낸다(부분 갱신).
 *    커버 ImagePicker 는 webp 고정 — 이 탭과 무관.
 *
 * ② 미사용 미디어 정리(M14): 어느 글·설정에서도 참조되지 않는 media 레코드·orphan 파일을
 *    안전하게 정리. **SUPER_ADMIN 전용**(M14-D3). dryRun 미리보기 → 확인 모달 → 실삭제.
 *    보존기간 N일 이내 최근 업로드는 백엔드가 자동 보호한다(M14-D4). 자체 상태/호출이라
 *    부모의 탭별 저장 흐름과 무관(즉시 실행).
 */
"use client";

import { useState } from "react";
import { Modal, useToast, useAuth, IconTrash, IconAlert } from "@/components/admin";
import { mediaApi } from "@/lib/admin";
import { AdminApiError } from "@/lib/admin";
import type { MediaGcReport } from "@/lib/admin";

/** 미디어 폼 상태 — 부모 FormState.mediaDefaultFormat 과 1:1 대응. */
export interface MediaConfig {
  /** 사이트 기본 이미지 저장 포맷. */
  mediaDefaultFormat: "webp" | "avif";
}

interface MediaTabProps {
  value: MediaConfig;
  onChange: (patch: Partial<MediaConfig>) => void;
}

// ── 크기·날짜 포맷 ──────────────────────────────────────────────
function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  if (kb >= 1) return `${kb.toFixed(0)} KB`;
  return `${bytes} B`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function candidateCount(r: MediaGcReport): number {
  return r.unreferencedRecords + r.orphanFiles;
}

export function MediaTab({ value, onChange }: MediaTabProps) {
  const { isSuperAdmin } = useAuth();

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 680 }}>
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

      {isSuperAdmin && <MediaGcSection />}
    </div>
  );
}

// ── 미사용 미디어 정리 섹션 (M14, SUPER_ADMIN) ──────────────────
function MediaGcSection() {
  const { toast } = useToast();

  const [report, setReport] = useState<MediaGcReport | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const preview = async () => {
    setPreviewing(true);
    try {
      const r = await mediaApi.runMediaGc(true);
      setReport(r);
    } catch (err) {
      const msg =
        err instanceof AdminApiError && err.message
          ? err.message
          : "미리보기를 불러오지 못했습니다";
      toast(msg, "err");
    } finally {
      setPreviewing(false);
    }
  };

  const runDelete = async () => {
    setDeleting(true);
    try {
      const r = await mediaApi.runMediaGc(false);
      setReport(r);
      setConfirmOpen(false);
      toast(
        `미사용 미디어 정리 완료 — 레코드 ${r.deletedRecords}개·파일 ${r.deletedFiles}개 삭제, ${formatBytes(r.freedBytes)} 확보`,
      );
    } catch (err) {
      const msg =
        err instanceof AdminApiError && err.message
          ? err.message
          : "삭제에 실패했습니다";
      toast(msg, "err");
    } finally {
      setDeleting(false);
    }
  };

  const candidates = report ? candidateCount(report) : 0;
  // 미리보기(dryRun) 결과에 후보가 있을 때만 삭제 버튼 노출.
  const showDeleteAction =
    report != null && report.dryRun && candidates > 0;
  // 실삭제 직후 결과(dryRun=false)는 후보가 0으로 돌아오므로 완료 안내로 표시.
  const justDeleted = report != null && !report.dryRun;

  return (
    <div className="card card-pad">
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>미사용 미디어 정리</div>
        <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
          어느 글 본문·커버·설정에서도 참조되지 않는 이미지(미참조 레코드)와, 기록 없이
          디스크에만 남은 파일(orphan)을 찾아 정리합니다. 먼저 미리보기로 대상을 확인한 뒤
          삭제하세요.
        </div>
      </div>

      <div className="flex gap-8" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn"
          onClick={() => void preview()}
          disabled={previewing || deleting}
        >
          {previewing ? "검사 중…" : "미리보기"}
        </button>
        {showDeleteAction && (
          <button
            type="button"
            className="btn danger"
            onClick={() => setConfirmOpen(true)}
            disabled={deleting}
          >
            <IconTrash />
            삭제 실행
          </button>
        )}
      </div>

      {report != null && (
        <div className="card card-pad" style={{ background: "var(--surface-2, transparent)" }}>
          {justDeleted ? (
            <p style={{ margin: 0, fontSize: 13.5 }}>
              레코드 <b>{report.deletedRecords}</b>개·파일{" "}
              <b>{report.deletedFiles}</b>개를 삭제하고{" "}
              <b>{formatBytes(report.freedBytes)}</b>를 확보했습니다.
            </p>
          ) : candidates === 0 ? (
            <p className="faint" style={{ margin: 0, fontSize: 13 }}>
              정리할 미사용 미디어가 없습니다.
            </p>
          ) : (
            <>
              <div className="gc-stats" style={{ display: "grid", gap: 4, fontSize: 13.5 }}>
                <div>
                  미참조 레코드: <b>{report.unreferencedRecords}</b>개
                </div>
                <div>
                  orphan 파일: <b>{report.orphanFiles}</b>개
                </div>
                <div className="faint">
                  보존기간({report.retentionDays}일) 이내 제외:{" "}
                  <b>{report.skippedRecent}</b>개 · 참조 URL{" "}
                  {report.referencedUrlCount}개
                </div>
              </div>

              {report.sampleRecords.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div className="faint" style={{ fontSize: 12, marginBottom: 4 }}>
                    미참조 레코드 샘플
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12.5, lineHeight: 1.7 }}>
                    {report.sampleRecords.map((s) => (
                      <li key={s.id} style={{ wordBreak: "break-all" }}>
                        <span className="mono">{s.filename}</span>{" "}
                        <span className="faint">
                          ({formatBytes(s.sizeBytes)} · {formatDate(s.createdAt)})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {report.sampleOrphanFiles.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div className="faint" style={{ fontSize: 12, marginBottom: 4 }}>
                    orphan 파일 샘플
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12.5, lineHeight: 1.7 }}>
                    {report.sampleOrphanFiles.map((p) => (
                      <li key={p} className="mono" style={{ wordBreak: "break-all" }}>
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <p className="hint" style={{ marginTop: 12 }}>
        최근 업로드(보존기간 이내)는 작성 중인 글을 보호하기 위해 자동으로 제외됩니다.
        삭제는 되돌릴 수 없습니다.
      </p>

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!deleting) setConfirmOpen(false);
        }}
        title="미사용 미디어 삭제"
        footer={
          <>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setConfirmOpen(false)}
              disabled={deleting}
            >
              취소
            </button>
            <button
              type="button"
              className="btn danger-solid"
              onClick={() => void runDelete()}
              disabled={deleting}
            >
              {deleting ? "삭제 중…" : "삭제 실행"}
            </button>
          </>
        }
      >
        <div className="alert warn" style={{ marginBottom: 12 }}>
          <IconAlert />
          되돌릴 수 없습니다.
        </div>
        <p style={{ margin: 0, fontSize: 13.5 }}>
          미참조 레코드 <b>{report?.unreferencedRecords ?? 0}</b>개·orphan 파일{" "}
          <b>{report?.orphanFiles ?? 0}</b>개를 영구 삭제합니다. 참조 중인 이미지와
          보존기간 이내 최근 업로드는 삭제되지 않습니다.
        </p>
      </Modal>
    </div>
  );
}
