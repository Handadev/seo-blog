/*
 * 표(table) TipTap 확장 (M12 — 텍스트 서식 8종, tasks.md M12 표).
 *
 * **마크업 계약(불변 — lane B 살균표와 정합)**: getHTML 출력은
 *   <table><tbody><tr><th|td>…</th|td></tr></tbody></table>
 * 만 나와야 한다(colgroup·col·style 없음). 그래야 발행 시 살균표(table~td + colspan/rowspan)를
 * 통과해 보존된다(M6-FE-3).
 *
 * 기본 @tiptap/extension-table 은 resizable:false 여도 renderHTML 에서 항상
 * <colgroup><col style=…> 와 <table style="min-width:…"> 를 직렬화한다(컬럼 리사이즈용
 * NodeView 와 별개로 getHTML/클립보드 직렬화에 colgroup·style 이 섞임). 이는 계약 위반이라
 * renderHTML 만 오버라이드해 colgroup·style 을 제거한다.
 *
 * 표시(에디터 화면)는 resizable:false 일 때도 TableView NodeView 가 담당하므로(addNodeView
 * 가 null 을 반환하지 않음) renderHTML 오버라이드는 직렬화에만 영향 — 화면 렌더는 그대로다.
 */
import { Table } from "@tiptap/extension-table";
import { mergeAttributes } from "@tiptap/core";

/**
 * 계약 정합 표 확장 — renderHTML 에서 colgroup·style 을 빼고 <table class>…<tbody> 만 산출.
 * Table.configure({ resizable:false, HTMLAttributes:{ class } }) 처럼 사용한다.
 */
export const TableClean = Table.extend({
  renderHTML({ HTMLAttributes }) {
    // 기본 구현이 주입하던 colgroup·style 을 제거. class 등 HTMLAttributes 는 보존.
    return [
      "table",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      ["tbody", 0],
    ];
  },
});
