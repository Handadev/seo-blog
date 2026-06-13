/*
 * 에디터 커스텀 TipTap 노드 (M6 — T6.20, screen-spec §5.4.2·security-spec §6.1·base_concept 7.1).
 *
 * **백엔드 HtmlSanitizer(1차 살균, security-spec §6.1)** 허용표와 정합되는 HTML 을 산출해야
 * 발행 시 노드가 보존된다. 허용된 커스텀 래퍼는 다음 3종뿐:
 *   - CTA 버튼   : <a class="btn" href>             (class 화이트리스트 "btn")
 *   - 콜아웃     : <div class="callout">…</div>      (class 화이트리스트 "callout")
 *   - 임베드     : <figure class="embed"><iframe …>  (iframe src 도메인 화이트리스트)
 * 그 외 class·data-* 는 살균 단계에서 제거되므로(예: a.cta-block·div.embed[data-embed-url] 는
 * 깨진다) 위 형태를 정확히 따른다. 공개 ProseBody·에디터 tt-body 도 동일 클래스로 렌더해 WYSIWYG.
 *
 * 임베드 iframe src 는 youtube/youtube-nocookie/vimeo 만 허용(살균 화이트리스트와 동일).
 * 사용자 입력 URL(시청 페이지·공유 링크)을 embed src 로 정규화한다.
 */
import { Node, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    ctaBlock: {
      /** CTA 버튼 노드 삽입. */
      setCtaBlock: (attrs: { label: string; href: string }) => ReturnType;
    };
    embedBlock: {
      /** 임베드 삽입 — 입력 URL 을 화이트리스트 embed src 로 정규화. */
      setEmbedBlock: (attrs: { url: string }) => ReturnType;
    };
    calloutBlock: {
      /** 콜아웃 박스 삽입(텍스트 포함 블록). */
      setCalloutBlock: () => ReturnType;
    };
  }
}

/**
 * 입력 URL → 허용 도메인 embed iframe src. 미지원·파싱 실패 시 null(노드 미삽입).
 * 지원: youtube.com/watch?v=·youtu.be/·youtube(-nocookie).com/embed/, vimeo.com/{id}·player.vimeo.com/video/{id}.
 */
export function toEmbedSrc(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");

  // YouTube
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "m.youtube.com") {
    if (u.pathname.startsWith("/embed/")) {
      const id = u.pathname.slice("/embed/".length).split("/")[0];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    const v = u.searchParams.get("v");
    return v ? `https://www.youtube-nocookie.com/embed/${v}` : null;
  }
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }

  // Vimeo
  if (host === "vimeo.com") {
    const id = u.pathname.split("/").filter(Boolean)[0];
    return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host === "player.vimeo.com") {
    return u.pathname.startsWith("/video/") ? `https://player.vimeo.com${u.pathname}` : null;
  }

  return null;
}

/**
 * CTA 버튼 — <a class="btn" href>label →</a>. 살균 허용(a.btn). atom(내부 편집 없음).
 */
export const CtaBlock = Node.create({
  name: "ctaBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      label: { default: "자세히 보기" },
      href: { default: "#" },
    };
  },

  parseHTML() {
    return [{ tag: "a.btn" }];
  },

  renderHTML({ HTMLAttributes, node }) {
    const { label, href } = node.attrs as { label: string; href: string };
    return [
      "a",
      mergeAttributes(HTMLAttributes, { class: "btn", href: href || "#" }),
      `${label} →`,
    ];
  },

  addCommands() {
    return {
      setCtaBlock:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});

/**
 * 임베드 — <figure class="embed"><iframe src allowfullscreen frameborder=0></figure>.
 * 살균 허용(figure.embed + iframe[src 화이트리스트 도메인]). src 는 정규화된 embed URL 만 보존.
 */
export const EmbedBlock = Node.create({
  name: "embedBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      src: {
        default: "",
        // <figure class="embed"> 내부 <iframe src> 에서 복원.
        parseHTML: (el) => el.querySelector("iframe")?.getAttribute("src") ?? "",
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "figure.embed" }];
  },

  renderHTML({ HTMLAttributes, node }) {
    const src = (node.attrs as { src: string }).src;
    return [
      "figure",
      mergeAttributes(HTMLAttributes, { class: "embed" }),
      [
        "iframe",
        {
          src,
          width: "560",
          height: "315",
          allow:
            "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
          allowfullscreen: "true",
          frameborder: "0",
        },
      ],
    ];
  },

  addCommands() {
    return {
      setEmbedBlock:
        (attrs) =>
        ({ commands }) => {
          const src = toEmbedSrc(attrs.url);
          if (!src) return false;
          return commands.insertContent({ type: this.name, attrs: { src } });
        },
    };
  },
});

/**
 * 콜아웃 — <div class="callout">…</div>. 살균 허용(div.callout). 제휴 고지 등(X-31).
 */
export const CalloutBlock = Node.create({
  name: "calloutBlock",
  group: "block",
  content: "block+",
  defining: true,

  parseHTML() {
    return [{ tag: "div.callout" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "callout" }), 0];
  },

  addCommands() {
    return {
      setCalloutBlock:
        () =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "이 글에는 제휴 링크가 포함되어 있으며, 구매 시 일정액의 수수료를 받을 수 있습니다.",
                  },
                ],
              },
            ],
          }),
    };
  },
});
