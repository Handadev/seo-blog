/*
 * 블록 카드 (T7.10). 레퍼런스 home-builder.js .block-card 이식 — 드래그 핸들·type 아이콘·
 * 이름/요약·게재상태 pill·표시 switch·옵션 펼침·삭제 + 펼침 시 옵션 폼(BlockOptions).
 *
 * 드래그 순서변경은 HTML5 DnD(draggable + dragstart/over/drop)로 구현한다(레퍼런스 동일).
 * 순서변경 자체는 상위(page)가 인덱스 기반으로 처리하고, 카드는 from/to index 만 통지한다.
 */
"use client";

import { useState } from "react";
import type { AdminHomeBlock } from "@/lib/admin/home-layout";
import type { AdminCategory } from "@/lib/admin/categories";
import { BlockOptions } from "./BlockOptions";
import { BLOCK_ICONS, adStatus, blockName, blockSummary } from "./blockMeta";
import styles from "./builder.module.css";

interface Props {
  block: AdminHomeBlock;
  index: number;
  categories: AdminCategory[];
  onToggle: () => void;
  onRemove: () => void;
  onOptsChange: (patch: Record<string, unknown>) => void;
  /**
   * 드래그로 from index 의 블록을 target index 의 위(before=true)/아래(before=false)에 놓는다.
   * 실제 splice 보정(from<to 시 -1 등)은 상위 page 가 처리한다(레퍼런스 동일).
   */
  onReorder: (from: number, target: number, before: boolean) => void;
  /** 드래그 중인 카드의 index(없으면 null). 상위가 단일 소스로 보관. */
  draggingIndex: number | null;
  setDraggingIndex: (i: number | null) => void;
}

export function BlockCard({
  block,
  index,
  categories,
  onToggle,
  onRemove,
  onOptsChange,
  onReorder,
  draggingIndex,
  setDraggingIndex,
}: Props) {
  const [open, setOpen] = useState(false);
  const [dropTarget, setDropTarget] = useState(false);

  const st = block.type === "ad" ? adStatus(block.opts) : null;

  return (
    <div
      className={[
        styles.blockCard,
        block.enabled ? "" : styles.off,
        dropTarget ? styles.dropTarget : "",
      ]
        .filter(Boolean)
        .join(" ")}
      draggable
      onDragStart={(e) => {
        setDraggingIndex(index);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => {
        setDraggingIndex(null);
        setDropTarget(false);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (draggingIndex !== null && draggingIndex !== index) setDropTarget(true);
      }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDropTarget(false);
        if (draggingIndex === null || draggingIndex === index) return;
        const rect = e.currentTarget.getBoundingClientRect();
        // 카드 상반부에 놓으면 이 카드의 위, 하반부면 아래에 삽입.
        const before = e.clientY <= rect.top + rect.height / 2;
        onReorder(draggingIndex, index, before);
        setDraggingIndex(null);
      }}
    >
      <div className={styles.bcHead}>
        <span className={styles.bcHandle} title="드래그하여 순서 변경" aria-hidden>
          <svg viewBox="0 0 24 24" fill="currentColor">
            <circle cx="9" cy="6" r="1.4" />
            <circle cx="15" cy="6" r="1.4" />
            <circle cx="9" cy="12" r="1.4" />
            <circle cx="15" cy="12" r="1.4" />
            <circle cx="9" cy="18" r="1.4" />
            <circle cx="15" cy="18" r="1.4" />
          </svg>
        </span>
        <span className={styles.bcIco}>{BLOCK_ICONS[block.type]}</span>
        <span className={styles.bcMeta}>
          <span className={styles.bcTitleline}>
            <span className={styles.bcName}>{blockName(block)}</span>
            {st && <span className={`${styles.adPill} ${styles[st.key]}`}>{st.label}</span>}
          </span>
          <span className={styles.bcSum}>{blockSummary(block)}</span>
        </span>
        <span className={styles.bcActions}>
          <button
            type="button"
            className={`switch${block.enabled ? " on" : ""}`}
            aria-pressed={block.enabled}
            aria-label="표시/숨김"
            title="표시/숨김"
            onClick={onToggle}
          />
          <button
            type="button"
            className={`icon-btn sm bare ${styles.bcExpand}${open ? ` ${styles.expanded}` : ""}`}
            aria-expanded={open}
            aria-label="옵션 펼치기"
            title="옵션"
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-btn sm bare"
            aria-label="블록 삭제"
            title="삭제"
            onClick={onRemove}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
            </svg>
          </button>
        </span>
      </div>
      {open && (
        <div className={styles.bcBody}>
          <BlockOptions block={block} categories={categories} onChange={onOptsChange} />
        </div>
      )}
    </div>
  );
}
