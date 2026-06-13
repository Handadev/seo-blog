/*
 * 블록 추가 모달 (T7.10). 레퍼런스 home-builder.js #type-grid 이식 — 7종 type 그리드.
 * 선택 시 onAdd(type) 후 닫힘. 카탈로그 메타(이름·설명·아이콘)로 버튼을 그린다.
 */
"use client";

import { Modal } from "@/components/admin";
import type { HomeBlockType } from "@/lib/admin/home-layout";
import { CATALOG, CATALOG_ORDER } from "./catalog";
import { BLOCK_ICONS } from "./blockMeta";
import styles from "./builder.module.css";

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (type: HomeBlockType) => void;
}

export function AddBlockModal({ open, onClose, onAdd }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="블록 추가" wide>
      <div className={styles.typeGrid}>
        {CATALOG_ORDER.map((type) => {
          const c = CATALOG[type];
          return (
            <button
              key={type}
              type="button"
              className={styles.typeOpt}
              onClick={() => {
                onAdd(type);
                onClose();
              }}
            >
              <span className={styles.typeIco}>{BLOCK_ICONS[type]}</span>
              <span>
                <h4>{c.name}</h4>
                <p>{c.desc}</p>
              </span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
