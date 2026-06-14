/*
 * 내부 글 링크 마크 (M10 — 에디터 내부 글 링크, reference admin/editor.html).
 *
 * 기본 Link 마크(StarterKit)는 href·target·rel 만 왕복(round-trip)하고 `class`·`data-*` 는
 * parseHTML 단계에서 읽지 않는다. 내부 글 링크는 공개·에디터 양쪽에서
 *   <a class="post-link" href="/posts/{slug}" data-internal>제목</a>
 * 형태로 보존돼야(WYSIWYG·재편집) 하므로, 기본 Link 를 확장해 `class`·`data-internal` 을
 * 명시적으로 파싱·렌더한다.
 *
 * 산출 HTML(정확):
 *   - 내부 글 링크(data-internal): <a class="post-link" href="/posts/{slug}" data-internal>제목</a>
 *     같은 사이트 내부 이동이므로 rel(nofollow 등)·target 을 붙이지 않는다(SEO — 내부링크에
 *     nofollow 부적절). 기본 Link.renderHTML 은 options.HTMLAttributes(rel="… nofollow")를
 *     모든 링크에 mergeAttributes 로 주입하므로, renderHTML 을 오버라이드해 내부링크에서는
 *     해당 rel·target 을 제거한다.
 *   - 외부 링크: 기본 Link.renderHTML 그대로(rel="noopener noreferrer nofollow" 등 유지).
 *
 * 백엔드 HtmlSanitizer 는 a.post-link · 상대경로 href(/posts/…) · data-internal 을 보존한다
 * (M10 worker-backend).
 *
 * StarterKit 의 link 는 BodyEditor 에서 link:false 로 끄고 이 PostLink 로 대체한다
 * (외부 링크 삽입·자동 링크·붙여넣기 핸들링은 그대로 유지하면서 class·data-internal 만 추가).
 */
import { Link } from "@tiptap/extension-link";

/**
 * 확장 Link 마크 — 기본 동작(href·target·rel·autolink·붙여넣기) 위에
 * `class`·`data-internal` 속성을 왕복 보존한다. 일반 외부 링크는 class 없이,
 * 내부 글 링크는 class="post-link" + data-internal(+ rel·target 없음)로 삽입된다.
 */
export const PostLink = Link.extend({
  addAttributes() {
    return {
      // 기본 Link 의 href·target·rel·title 속성 유지.
      ...this.parent?.(),
      // class — 기존 HTML 에서 그대로 복원(기본 Link 는 default 만 렌더, 파싱 안 함).
      class: {
        default: null,
        parseHTML: (el) => el.getAttribute("class"),
        renderHTML: (attrs) =>
          attrs.class ? { class: attrs.class as string } : {},
      },
      // data-internal — 내부 글 링크 표식. boolean 속성으로 왕복.
      dataInternal: {
        default: null,
        parseHTML: (el) => (el.hasAttribute("data-internal") ? "" : null),
        renderHTML: (attrs) =>
          attrs.dataInternal !== null ? { "data-internal": "" } : {},
      },
    };
  },

  renderHTML(props) {
    const { HTMLAttributes } = props;
    // HTMLAttributes 는 각 속성의 renderHTML 을 거친 결과 — data-internal 마커는
    // 여기서 "data-internal" 키로 존재한다(dataInternal 캐멀키 아님).
    const isInternal = HTMLAttributes["data-internal"] !== undefined;
    // 외부 링크는 기본 렌더(rel·target 유지). 내부 글 링크만 rel·target 을 떼고
    // options.HTMLAttributes(전역 rel="… nofollow") 주입을 우회한다.
    if (!isInternal) {
      return this.parent!(props);
    }
    // 내부링크: 마크 자체 속성만 사용하고 rel·target 은 비운다(상대경로 href·class·data-internal).
    const attrs: Record<string, unknown> = { ...HTMLAttributes };
    delete attrs.rel;
    delete attrs.target;
    return ["a", attrs, 0];
  },
});
