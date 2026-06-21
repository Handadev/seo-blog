/*
 * 관리자 raw HTML 블록 노드 (M25 — 자유 HTML/CSS, JS 차단).
 *
 * **마크업 계약(백엔드 HtmlSanitizer 정합)**: getHTML 출력은
 *   <div class="raw-html">…관리자 입력 HTML…</div>
 * 형태여야 한다. 백엔드 살균이 이 컨테이너 내부만 relaxedSafelist(관대 프로파일)로 정제하되
 * <script>·on*·javascript:·<style> 태그는 제거한다(JS 차단 불변). 컨테이너 class "raw-html" 은
 * ALLOWED_DIV_CLASSES 에 추가됨.
 *
 * **raw 직렬화 난점**: TipTap renderHTML 의 array 형식([tag, attrs, …])으로는 임의 HTML 문자열을
 * 자식으로 넣을 수 없다. 그래서 renderHTML 에서 DOM 엘리먼트를 직접 만들어 innerHTML 로 raw 를
 * 펼치고 그 노드를 반환한다 — ProseMirror DOMSerializer 가 outerHTML(innerHTML 포함)로 직렬화하므로
 * getHTML 에 raw 가 그대로 출력된다. 라운드트립(재편집)은 parseHTML 이 div.raw-html 의 innerHTML 을
 * html 속성으로 복원한다. atom 노드라 내부는 ProseMirror 가 자식 노드로 파싱하지 않는다.
 *
 * 보안: 에디터(관리자 전용) 미리보기에 raw 가 innerHTML 로 들어가지만, innerHTML 로 삽입된 <script>
 * 는 브라우저 사양상 실행되지 않는다. 공개 발행 본문은 백엔드 살균 + 프론트 DOMPurify(ProseBody)가
 * JS 를 제거한다. 삽입·편집 UI 는 BodyEditor 툴바(rawHtml 노드 선택 시 편집)가 담당한다.
 */
import { Node } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    rawHtml: {
      /** raw HTML 블록 삽입. */
      setRawHtml: (attrs: { html: string }) => ReturnType;
      /** 선택된 raw HTML 블록의 내용 갱신(편집). */
      updateRawHtml: (attrs: { html: string }) => ReturnType;
    };
  }
}

export const RawHtml = Node.create({
  name: "rawHtml",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      html: {
        default: "",
        // div.raw-html 의 innerHTML 을 그대로 보관(재편집 라운드트립). 직렬화는 node renderHTML 이 담당.
        parseHTML: (el) => (el as HTMLElement).innerHTML,
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div.raw-html" }];
  },

  renderHTML({ node }) {
    // getHTML 은 항상 브라우저(BodyEditor)에서만 호출되지만, 향후 서버 generateHTML 도입 시
    // document 부재로 크래시하지 않도록 폴백 — 컨테이너만 출력(현재 미사용 경로의 안전망).
    if (typeof document === "undefined") {
      return ["div", { class: "raw-html" }];
    }
    const dom = document.createElement("div");
    dom.className = "raw-html";
    dom.innerHTML = (node.attrs.html as string) ?? "";
    return dom;
  },

  addCommands() {
    return {
      setRawHtml:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
      updateRawHtml:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs),
    };
  },
});
