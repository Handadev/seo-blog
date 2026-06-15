/*
 * 본문 이미지 figure 노드 (M13 — tasks.md M13-D2·D2b·D3, editor-media.html L62~67).
 *
 * **마크업 계약(불변 — 백엔드 살균표·M6-FE-3 정합)**: getHTML 출력은
 *   <figure class="tt-figure"><img src alt><figcaption>캡션</figcaption></figure>
 * 만 나와야 한다. 살균표에 figure.tt-figure·img·figcaption 추가됨(M13.1). figcaption 은
 * 편집 가능한 인라인 텍스트(content="inline*")로, NodeView 의 contentDOM 으로 노출한다.
 *
 * data-media-id(에디터 추적용): renderHTML 에 포함하되 **발행 HTML 에선 백엔드 살균이 제거**한다
 * (공개 노출 안 됨). 따라서 재편집 라운드트립(D2b)에서는 저장본 figure 에 data-media-id 가 없으므로
 * 사용판정·본문위치·배지는 **img src URL ↔ media.url 매칭**으로 한다(이 노드는 src 만 신뢰).
 *
 * 표시(에디터 화면)는 NodeView 가 담당 — figcaption 빈값 placeholder 는 CSS([data-empty]:empty)로.
 * table-ext.ts(renderHTML 오버라이드)·nodes.ts(커스텀 노드) 패턴과 동형.
 */
import { Node, mergeAttributes, type CommandProps } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    ttFigure: {
      /** 본문 이미지 figure 삽입(캡션 포함). */
      setFigure: (attrs: {
        src: string;
        alt?: string;
        mediaId?: number | null;
        caption?: string;
      }) => ReturnType;
    };
  }
}

export interface FigureAttrs {
  src: string;
  alt: string;
  /** 에디터 추적용(발행 시 살균 제거). null 이면 미부여(재편집 로드 직후 — URL 매칭으로 재부여). */
  mediaId: number | null;
}

export const Figure = Node.create({
  name: "ttFigure",
  group: "block",
  // 캡션 = 편집 가능한 인라인 텍스트.
  content: "inline*",
  draggable: true,
  isolating: true,
  // figcaption 만 선택/편집되도록 — 노드 전체는 드래그·삭제 단위.
  selectable: true,

  addAttributes() {
    return {
      src: { default: "" },
      alt: { default: "" },
      mediaId: {
        default: null,
        // data-media-id 가 있으면 숫자로 복원(신규 삽입 직후 본문). 저장본엔 없음 → null.
        parseHTML: (el) => {
          const raw = (el as HTMLElement).getAttribute("data-media-id");
          if (raw == null || raw === "") return null;
          const n = Number(raw);
          return Number.isFinite(n) ? n : null;
        },
        renderHTML: (attrs) =>
          attrs.mediaId != null ? { "data-media-id": String(attrs.mediaId) } : {},
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "figure.tt-figure",
        // 캡션 텍스트는 figcaption 자식에서 파싱(아래 contentElement).
        contentElement: "figcaption",
        getAttrs: (el) => {
          const fig = el as HTMLElement;
          const img = fig.querySelector("img");
          return {
            src: img?.getAttribute("src") ?? "",
            alt: img?.getAttribute("alt") ?? "",
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    const { src, alt } = node.attrs as FigureAttrs;
    // data-media-id 는 addAttributes.renderHTML 로 HTMLAttributes 에 합류(있을 때만).
    return [
      "figure",
      mergeAttributes(this.options.HTMLAttributes ?? {}, HTMLAttributes, {
        class: "tt-figure",
      }),
      ["img", { src, alt, loading: "lazy" }],
      ["figcaption", 0],
    ];
  },

  // figcaption 을 편집 가능하게(contentDOM). img 는 비편집 영역.
  addNodeView() {
    return ({ node }) => {
      const figure = document.createElement("figure");
      figure.className = "tt-figure";
      const attrs = node.attrs as FigureAttrs;
      if (attrs.mediaId != null) {
        figure.setAttribute("data-media-id", String(attrs.mediaId));
      }

      const img = document.createElement("img");
      img.src = attrs.src;
      img.alt = attrs.alt;
      img.loading = "lazy";
      img.contentEditable = "false";

      const caption = document.createElement("figcaption");
      // 빈 캡션 placeholder 는 CSS([data-empty]:empty::before)로.
      caption.setAttribute("data-empty", "");

      figure.append(img, caption);
      return { dom: figure, contentDOM: caption };
    };
  },

  addCommands() {
    return {
      setFigure:
        (attrs) =>
        ({ commands }: CommandProps) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              src: attrs.src,
              alt: attrs.alt ?? "",
              mediaId: attrs.mediaId ?? null,
            },
            content: attrs.caption
              ? [{ type: "text", text: attrs.caption }]
              : [],
          }),
    };
  },
});
