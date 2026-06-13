/*
 * 관리자 홈 레이아웃 빌더 (T7.10). screen-spec §5.5, 레퍼런스 admin/home-builder.html·home-builder.js
 * (localStorage → API 대체).
 *
 * 좌측: 블록 스택(드래그 순서변경·표시 switch·옵션 펼침·삭제·"블록 추가" 모달).
 * 우측: 실시간 미리보기(데스크톱/모바일 토글). 미리보기는 disabled 블록도 표시(태스크 요구).
 * dirty dot(Topbar) · 되돌리기(마지막 저장 복원) · "변경사항 적용"(updateHomeLayout → 백엔드 무효화).
 *
 * 상태: blocks(현재 편집본) + savedBlocks(마지막 저장 스냅샷, 되돌리기 기준). dirty 는
 * 단순히 blocks !== savedBlocks(JSON 비교)로 파생하지 않고 명시 플래그로 관리한다(편집 추적 단순).
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShell, Topbar, useToast } from "@/components/admin";
import {
  getHomeLayout,
  updateHomeLayout,
  nextUid,
  type AdminHomeBlock,
  type HomeBlockType,
} from "@/lib/admin/home-layout";
import { listCategories, type AdminCategory } from "@/lib/admin/categories";
import { AdminApiError } from "@/lib/admin/client";
import { CATALOG } from "@/components/admin/builder/catalog";
import { BlockCard } from "@/components/admin/builder/BlockCard";
import { AddBlockModal } from "@/components/admin/builder/AddBlockModal";
import { BuilderPreview } from "@/components/admin/builder/BuilderPreview";
import { Segment } from "@/components/admin";
import styles from "@/components/admin/builder/builder.module.css";

type Device = "desktop" | "mobile";

/** 깊은 복제(블록 + opts) — 스냅샷/되돌리기에서 opts 참조 공유를 끊는다. */
function cloneBlocks(blocks: AdminHomeBlock[]): AdminHomeBlock[] {
  return blocks.map((b) => ({ ...b, opts: { ...b.opts } }));
}

export default function HomeLayoutBuilderPage() {
  const { toast } = useToast();

  const [blocks, setBlocks] = useState<AdminHomeBlock[]>([]);
  const [savedBlocks, setSavedBlocks] = useState<AdminHomeBlock[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  const [addOpen, setAddOpen] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [layout, cats] = await Promise.all([getHomeLayout(), listCategories()]);
      setBlocks(layout);
      setSavedBlocks(cloneBlocks(layout));
      setCategories(cats);
      setDirty(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── 변형 헬퍼 ───────────────────────────────────────────────
  const toggle = useCallback((uid: number) => {
    setBlocks((cur) =>
      cur.map((b) => (b.uid === uid ? { ...b, enabled: !b.enabled } : b)),
    );
    setDirty(true);
  }, []);

  const remove = useCallback((uid: number) => {
    setBlocks((cur) => cur.filter((b) => b.uid !== uid));
    setDirty(true);
  }, []);

  const patchOpts = useCallback((uid: number, patch: Record<string, unknown>) => {
    setBlocks((cur) =>
      cur.map((b) => (b.uid === uid ? { ...b, opts: { ...b.opts, ...patch } } : b)),
    );
    setDirty(true);
  }, []);

  const add = useCallback((type: HomeBlockType) => {
    setBlocks((cur) => [
      ...cur,
      { uid: nextUid(), type, enabled: true, opts: { ...CATALOG[type].defaults } },
    ]);
    setDirty(true);
  }, []);

  const reorder = useCallback(
    (from: number, target: number, before: boolean) => {
      setBlocks((cur) => {
        const next = cur.slice();
        const [moved] = next.splice(from, 1);
        // splice 후 인덱스 보정: from < target 이면 target 이 1 줄어든다.
        let to = target;
        if (from < target) to -= 1;
        if (!before) to += 1;
        to = Math.max(0, Math.min(next.length, to));
        next.splice(to, 0, moved);
        return next;
      });
      setDirty(true);
    },
    [],
  );

  const reset = useCallback(() => {
    setBlocks(cloneBlocks(savedBlocks));
    setDirty(false);
    toast("마지막 저장 상태로 되돌렸습니다");
  }, [savedBlocks, toast]);

  const apply = useCallback(async () => {
    setSaving(true);
    try {
      const updated = await updateHomeLayout(blocks);
      setBlocks(updated);
      setSavedBlocks(cloneBlocks(updated));
      setDirty(false);
      toast("홈 구성이 적용되었습니다 · 공개 사이트에 반영됩니다");
    } catch (e) {
      const msg =
        e instanceof AdminApiError
          ? e.fields
            ? `검증 실패: ${Object.values(e.fields)[0]}`
            : e.message
          : "저장에 실패했습니다";
      toast(msg, "err");
    } finally {
      setSaving(false);
    }
  }, [blocks, toast]);

  const actions = useMemo(
    () => (
      <>
        <button type="button" className="btn" disabled={!dirty || saving} onClick={reset}>
          되돌리기
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!dirty || saving}
          onClick={() => void apply()}
        >
          {saving ? "적용 중…" : "변경사항 적용"}
        </button>
      </>
    ),
    [dirty, saving, reset, apply],
  );

  return (
    <AdminShell>
      <Topbar
        title="홈 레이아웃"
        breadcrumb="블록을 추가·정렬해 홈 화면을 구성합니다"
        dirty={dirty}
        actions={actions}
      />
      <div className="page-body">
        {loadError ? (
          <div className={styles.loadError}>
            <p>레이아웃을 불러오지 못했습니다.</p>
            <button type="button" className="btn" onClick={() => void load()}>
              다시 시도
            </button>
          </div>
        ) : (
          <div className={styles.builder}>
            <section className={styles.blockPane}>
              <div className={styles.blockPaneHead}>
                <h2 className={styles.paneTitle}>블록 구성</h2>
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={() => setAddOpen(true)}
                >
                  블록 추가
                </button>
              </div>
              {loading ? (
                <div className={styles.skeletonList}>
                  <div className={styles.skeletonCard} />
                  <div className={styles.skeletonCard} />
                  <div className={styles.skeletonCard} />
                </div>
              ) : blocks.length === 0 ? (
                <div className={styles.blockEmpty}>
                  아직 블록이 없습니다. <b>블록 추가</b>로 시작하세요.
                </div>
              ) : (
                <div className={styles.blockList}>
                  {blocks.map((b, i) => (
                    <BlockCard
                      key={b.uid}
                      block={b}
                      index={i}
                      categories={categories}
                      onToggle={() => toggle(b.uid)}
                      onRemove={() => remove(b.uid)}
                      onOptsChange={(patch) => patchOpts(b.uid, patch)}
                      onReorder={reorder}
                      draggingIndex={draggingIndex}
                      setDraggingIndex={setDraggingIndex}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className={styles.previewPane}>
              <div className={styles.previewPaneHead}>
                <h2 className={styles.paneTitle}>미리보기</h2>
                <Segment
                  value={device}
                  onChange={(v) => setDevice(v as Device)}
                  options={[
                    { value: "desktop", label: "데스크톱" },
                    { value: "mobile", label: "모바일" },
                  ]}
                />
              </div>
              <BuilderPreview blocks={blocks} device={device} />
            </section>
          </div>
        )}
      </div>
      <AddBlockModal open={addOpen} onClose={() => setAddOpen(false)} onAdd={add} />
    </AdminShell>
  );
}
