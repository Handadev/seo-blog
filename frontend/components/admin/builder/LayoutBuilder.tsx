/*
 * 레이아웃 빌더(controlled) — 홈빌더 page.tsx 의 블록 편집 로직을 재사용 가능한 형태로 추출(M20.2).
 *
 * 홈 레이아웃 page(app/(admin)/admin/home-layout/page.tsx)는 자체 상태로 빌더를 굴리지만,
 * 카테고리 편집 모달은 폼 상태의 일부로 layout 을 관리해야 한다(부모 controlled). 그래서
 * 블록 추가/순서변경/표시토글/옵션패치/삭제 로직만 떼어 이 컴포넌트에 담고, 값(blocks)·변경
 * (onChange)을 props 로 받는다. 좌측 블록 스택 + 우측 미리보기 구성은 홈빌더와 동형이며,
 * BlockCard·AddBlockModal·BuilderPreview·CATALOG 는 홈빌더 컴포넌트를 그대로 import 재사용한다.
 *
 * AdminHomeBlock(uid 포함)을 다루므로 부모는 toAdminBlocks/toWireBlocks 로 와이어 변환을 한다.
 */
"use client";

import { useCallback, useState } from "react";
import { Segment } from "@/components/admin";
import {
  nextUid,
  type AdminHomeBlock,
  type HomeBlockType,
} from "@/lib/admin/home-layout";
import type { AdminCategory } from "@/lib/admin/categories";
import { CATALOG, CATEGORY_CATALOG_ORDER } from "./catalog";
import { BlockCard } from "./BlockCard";
import { AddBlockModal } from "./AddBlockModal";
import { BuilderPreview } from "./BuilderPreview";
import styles from "./builder.module.css";

type Device = "desktop" | "mobile";

interface Props {
  /** 현재 블록(uid 포함). 부모가 폼 상태로 보관. */
  blocks: AdminHomeBlock[];
  /** 블록 배열 변경 통지(부모가 dirty·미리보기 갱신). */
  onChange: (blocks: AdminHomeBlock[]) => void;
  /** 옵션 폼의 카테고리 셀렉트 채움용. */
  categories: AdminCategory[];
}

/** 컴팩트 변형(모달 내부) — 좌/우 2열 대신 세로 스택. */
export function LayoutBuilder({ blocks, onChange, categories }: Props) {
  const [device, setDevice] = useState<Device>("desktop");
  const [addOpen, setAddOpen] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  const toggle = useCallback(
    (uid: number) => {
      onChange(
        blocks.map((b) => (b.uid === uid ? { ...b, enabled: !b.enabled } : b)),
      );
    },
    [blocks, onChange],
  );

  const remove = useCallback(
    (uid: number) => {
      onChange(blocks.filter((b) => b.uid !== uid));
    },
    [blocks, onChange],
  );

  const patchOpts = useCallback(
    (uid: number, patch: Record<string, unknown>) => {
      onChange(
        blocks.map((b) =>
          b.uid === uid ? { ...b, opts: { ...b.opts, ...patch } } : b,
        ),
      );
    },
    [blocks, onChange],
  );

  const add = useCallback(
    (type: HomeBlockType) => {
      onChange([
        ...blocks,
        { uid: nextUid(), type, enabled: true, opts: { ...CATALOG[type].defaults } },
      ]);
    },
    [blocks, onChange],
  );

  const reorder = useCallback(
    (from: number, target: number, before: boolean) => {
      const next = blocks.slice();
      const [moved] = next.splice(from, 1);
      // splice 후 인덱스 보정: from < target 이면 target 이 1 줄어든다(홈빌더 동일).
      let to = target;
      if (from < target) to -= 1;
      if (!before) to += 1;
      to = Math.max(0, Math.min(next.length, to));
      next.splice(to, 0, moved);
      onChange(next);
    },
    [blocks, onChange],
  );

  return (
    <div className={styles.catBuilder}>
      <div className={styles.catBuilderHead}>
        <span className={styles.catBuilderHint}>
          블록을 추가·정렬해 이 카테고리 페이지를 구성합니다. 글 목록 블록을 모두 지우면 순수
          랜딩 페이지가 되고, 비워두면 기본 글 목록으로 표시됩니다.
        </span>
        <button
          type="button"
          className="btn primary sm"
          onClick={() => setAddOpen(true)}
        >
          블록 추가
        </button>
      </div>

      {blocks.length === 0 ? (
        <div className={styles.blockEmpty}>
          블록이 없습니다(순수 랜딩). <b>블록 추가</b>로 글 목록을 넣으세요. 비워두면 공개
          페이지엔 기본 글 목록이 표시됩니다.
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

      {blocks.length > 0 && (
        <div className={styles.catPreview}>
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
        </div>
      )}

      <AddBlockModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={add}
        order={CATEGORY_CATALOG_ORDER}
      />
    </div>
  );
}
