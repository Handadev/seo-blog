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

/**
 * 본문 이미지 크기 프리셋(M18). 마크업 계약(백엔드 살균 allowlist 와 정합):
 *   'sm'   → figure.tt-figure.size-sm   (작게)
 *   null   → figure.tt-figure           (기본 — size 클래스 없음)
 *   'wide' → figure.tt-figure.size-wide (와이드)
 * 이 세 형태만 발행 시 살균을 통과한다(다른 size 값/인라인 style 은 제거).
 */
export type FigureSize = "sm" | "wide" | null;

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
  /** 크기 프리셋(M18) — 'sm' | null(기본) | 'wide'. */
  size: FigureSize;
}

/** size 프리셋 → figure class 합성(계약: tt-figure / tt-figure size-sm / tt-figure size-wide). */
function figureClass(size: FigureSize): string {
  if (size === "sm") return "tt-figure size-sm";
  if (size === "wide") return "tt-figure size-wide";
  return "tt-figure";
}

/** 프리셋 토글 UI 정의(라벨·size 값). */
const SIZE_PRESETS: { size: FigureSize; label: string; title: string }[] = [
  { size: "sm", label: "작게", title: "작게(가운데 정렬)" },
  { size: null, label: "기본", title: "기본 크기" },
  { size: "wide", label: "와이드", title: "와이드(본문보다 넓게)" },
];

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
      // 크기 프리셋(M18). 클래스 합성은 node renderHTML 에서 일괄 수행하므로
      // 여기선 비렌더 속성(렌더HTML {} )으로 두고 값만 보존한다. parseHTML 은
      // node parseHTML(getAttrs)에서 class 기반으로 복원하므로 false.
      size: {
        default: null,
        rendered: false,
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
          // 저장본 class 에서 size 프리셋 복원(재편집 라운드트립 — M12 task-list/M13 패턴).
          const size: FigureSize = fig.classList.contains("size-sm")
            ? "sm"
            : fig.classList.contains("size-wide")
              ? "wide"
              : null;
          return {
            src: img?.getAttribute("src") ?? "",
            alt: img?.getAttribute("alt") ?? "",
            size,
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    const { src, alt, size } = node.attrs as FigureAttrs;
    // data-media-id 는 addAttributes.renderHTML 로 HTMLAttributes 에 합류(있을 때만).
    return [
      "figure",
      mergeAttributes(this.options.HTMLAttributes ?? {}, HTMLAttributes, {
        class: figureClass(size),
      }),
      ["img", { src, alt, loading: "lazy" }],
      ["figcaption", 0],
    ];
  },

  // figcaption 을 편집 가능하게(contentDOM). img 는 비편집 영역.
  // size 프리셋 토글 UI 는 figure 우상단에 비편집(contentEditable=false) 컨트롤로 노출 —
  // figcaption 편집(contentDOM)을 방해하지 않는다(locate 의 media-flash 는 figure dom 에 부여되므로 호환).
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const attrs = node.attrs as FigureAttrs;
      const figure = document.createElement("figure");
      figure.className = figureClass(attrs.size);
      if (attrs.mediaId != null) {
        figure.setAttribute("data-media-id", String(attrs.mediaId));
      }

      const img = document.createElement("img");
      img.src = attrs.src;
      img.alt = attrs.alt;
      img.loading = "lazy";
      img.contentEditable = "false";

      // 프리셋 토글 바(선택/호버 시 CSS 로 노출). 클릭 시 size 속성 갱신.
      const bar = document.createElement("div");
      bar.className = "tt-figsize";
      bar.contentEditable = "false";
      const btns: { el: HTMLButtonElement; size: FigureSize }[] = [];
      for (const preset of SIZE_PRESETS) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tt-figsize-btn";
        b.textContent = preset.label;
        b.title = preset.title;
        b.setAttribute("aria-label", preset.title);
        // mousedown 기본동작 차단 — 에디터 포커스/선택 보존(툴바 버튼과 동일).
        b.addEventListener("mousedown", (e) => e.preventDefault());
        b.addEventListener("click", (e) => {
          e.preventDefault();
          if (typeof getPos !== "function") return;
          const pos = getPos();
          if (pos == null) return;
          editor
            .chain()
            .command(({ tr }) => {
              tr.setNodeAttribute(pos, "size", preset.size);
              return true;
            })
            .run();
        });
        btns.push({ el: b, size: preset.size });
        bar.appendChild(b);
      }

      const caption = document.createElement("figcaption");
      // 빈 캡션 placeholder 는 CSS([data-empty]:empty::before)로.
      caption.setAttribute("data-empty", "");

      const syncActive = (size: FigureSize) => {
        for (const { el, size: s } of btns) el.classList.toggle("on", s === size);
      };
      syncActive(attrs.size);

      figure.append(bar, img, caption);
      return {
        dom: figure,
        contentDOM: caption,
        // 같은 노드 타입으로의 attrs 갱신(size 변경)은 DOM 을 재생성하지 않고 반영.
        update(updated) {
          if (updated.type.name !== node.type.name) return false;
          const next = updated.attrs as FigureAttrs;
          // size 클래스만 교체 — media-flash 등 외부 부여 transient 클래스 보존.
          figure.classList.remove("size-sm", "size-wide");
          if (next.size) figure.classList.add(`size-${next.size}`);
          if (next.mediaId != null) {
            figure.setAttribute("data-media-id", String(next.mediaId));
          } else {
            figure.removeAttribute("data-media-id");
          }
          syncActive(next.size);
          return true;
        },
      };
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
