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
      /** CTA 버튼 노드 삽입. color/size 는 프리셋(미지정 시 기본 accent·md). nofollow 미지정 시 true. */
      setCtaBlock: (attrs: {
        label: string;
        href: string;
        color?: CtaColor;
        size?: CtaSize;
        width?: CtaWidth;
        nofollow?: boolean;
      }) => ReturnType;
      /** 선택된 CTA 노드의 속성 갱신(재편집 — 라벨·href·프리셋·nofollow). */
      updateCtaBlock: (attrs: {
        label?: string;
        href?: string;
        color?: CtaColor;
        size?: CtaSize;
        width?: CtaWidth;
        nofollow?: boolean;
      }) => ReturnType;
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
 * CTA 프리셋(M19.6) — 색 3종·크기 3종. **고정 계약(백엔드 ALLOWED_A_CLASSES 정합)**:
 * 발행 마크업 a 클래스는 정확히 이 집합만 → btn · btn-accent/btn-neutral/btn-outline ·
 * btn-sm/btn-lg(md 는 클래스 없음). 인라인 style 금지(살균 제거) — 프리셋은 클래스로만 표현.
 */
export type CtaColor = "accent" | "neutral" | "outline";
export type CtaSize = "sm" | "md" | "lg";
/** 너비 — auto(글자 너비) 또는 full(본문 가로폭 꽉 채움, btn-block). */
export type CtaWidth = "auto" | "full";

const CTA_COLORS: CtaColor[] = ["accent", "neutral", "outline"];
const CTA_SIZES: CtaSize[] = ["sm", "md", "lg"];

/** color attr → 색 클래스(항상 1개). */
function ctaColorClass(color: CtaColor): string {
  return `btn-${color}`;
}
/** size attr → 크기 클래스(md 는 없음 → 빈 문자열). */
function ctaSizeClass(size: CtaSize): string {
  return size === "md" ? "" : `btn-${size}`;
}
/** width attr → 너비 클래스(auto 는 없음 → 빈 문자열, full → btn-block). */
function ctaWidthClass(width: CtaWidth): string {
  return width === "full" ? "btn-block" : "";
}

/** class 문자열에서 color/size/width 역파싱(parseHTML 라운드트립). 미지정·미허용 시 기본값. */
function ctaColorFromClass(cls: string | null): CtaColor {
  const set = (cls ?? "").split(/\s+/);
  return CTA_COLORS.find((c) => set.includes(`btn-${c}`)) ?? "accent";
}
function ctaSizeFromClass(cls: string | null): CtaSize {
  const set = (cls ?? "").split(/\s+/);
  return CTA_SIZES.find((s) => s !== "md" && set.includes(`btn-${s}`)) ?? "md";
}
function ctaWidthFromClass(cls: string | null): CtaWidth {
  return (cls ?? "").split(/\s+/).includes("btn-block") ? "full" : "auto";
}

/**
 * CTA 버튼 — <a class="btn btn-{color} [btn-{size}]" href>label →</a>. 살균 허용(a.btn + 프리셋
 * 클래스). atom(내부 편집 없음). color/size 는 클래스로만 직렬화(인라인 style 없음).
 */
export const CtaBlock = Node.create({
  name: "ctaBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      // label/href 도 라운드트립(M19.6 AC) — 재편집 시 본문 텍스트·href 복원.
      // renderHTML 이 `${label} →` 로 출력하므로 trailing 화살표(공백 포함)를 제거해 역파싱.
      label: {
        default: "자세히 보기",
        parseHTML: (el) => (el.textContent ?? "").replace(/\s*→\s*$/, "").trim() || "자세히 보기",
        renderHTML: () => ({}),
      },
      href: {
        default: "#",
        parseHTML: (el) => el.getAttribute("href") || "#",
        renderHTML: () => ({}),
      },
      // class 에서 역파싱(라운드트립). renderHTML 은 class 만 출력하므로 개별 attr 직렬화 없음.
      color: {
        default: "accent" as CtaColor,
        parseHTML: (el) => ctaColorFromClass(el.getAttribute("class")),
        renderHTML: () => ({}),
      },
      size: {
        default: "md" as CtaSize,
        parseHTML: (el) => ctaSizeFromClass(el.getAttribute("class")),
        renderHTML: () => ({}),
      },
      width: {
        default: "auto" as CtaWidth,
        parseHTML: (el) => ctaWidthFromClass(el.getAttribute("class")),
        renderHTML: () => ({}),
      },
      // nofollow — rel 속성으로 왕복(링크와 동형). renderHTML 이 rel 을 직접 출력하므로 개별 직렬화 없음.
      // 기존(rel 없는) 발행 버튼은 nofollow=false 로 복원된다.
      nofollow: {
        default: true,
        parseHTML: (el) => (el.getAttribute("rel") ?? "").split(/\s+/).includes("nofollow"),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "a.btn" }];
  },

  renderHTML({ HTMLAttributes, node }) {
    const { label, href, color, size, width, nofollow } = node.attrs as {
      label: string;
      href: string;
      color: CtaColor;
      size: CtaSize;
      width: CtaWidth;
      nofollow: boolean;
    };
    // class 는 항상 "btn" + 색클래스 + (md 가 아니면) 크기클래스 + (full 이면) btn-block. 고정 계약 순서.
    const cls = ["btn", ctaColorClass(color), ctaSizeClass(size), ctaWidthClass(width)]
      .filter(Boolean)
      .join(" ");
    // nofollow 선택 시에만 rel="nofollow" 출력(미선택이면 rel 없음 — 기존 버튼과 동일).
    const attrs: Record<string, string> = { class: cls, href: href || "#" };
    if (nofollow) attrs.rel = "nofollow";
    return ["a", mergeAttributes(HTMLAttributes, attrs), `${label} →`];
  },

  addCommands() {
    return {
      setCtaBlock:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
      // 현재 선택된 CTA 노드의 속성만 갱신(atom 노드라 updateAttributes 로 renderHTML 재산출).
      updateCtaBlock:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs),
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
