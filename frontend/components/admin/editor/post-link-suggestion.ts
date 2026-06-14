/*
 * `[[` 인라인 내부 글 링크 트리거 (M10 — reference admin/editor.html ②).
 *
 * 본문에서 `[[` 입력 시 캐럿 위치에 검색 팝업을 띄우고, 선택하면 트리거 텍스트(`[[질의`)를
 * <a class="post-link" href="/posts/{slug}" data-internal>제목</a> 로 치환한다.
 *
 * @tiptap/suggestion 유틸을 ProseMirror 플러그인으로 얹는다. 기본 Suggestion 은 단일 char
 * 트리거(@·#)를 가정하므로, 두 글자 `[[` 를 잡기 위해 char="[" + 커스텀 findSuggestionMatch
 * (`/\[\[([^\[\]\n]*)$/`, 레퍼런스 getCaretQuery 동형)로 트리거 규칙을 대체한다.
 *
 * 팝업 UI·검색은 React 쪽(BodyEditor)이 담당한다. 확장은 suggestion 생명주기(onStart·
 * onUpdate·onKeyDown·onExit)를 options 로 받은 controller 콜백으로 그대로 넘기고, 선택 시
 * command({ slug, title }) 로 마크를 삽입한다.
 */
import { Extension } from "@tiptap/core";
import Suggestion, {
  type SuggestionOptions,
  type SuggestionProps,
  type SuggestionKeyDownProps,
} from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";

/** 선택된 글 — 마크 삽입에 필요한 최소 정보. */
export interface PostLinkItem {
  slug: string;
  title: string;
}

/**
 * 팝업 렌더러(React) 가 구현하는 생명주기 핸들러. suggestion 의 props 를 그대로 전달한다.
 * onKeyDown 은 키 소비 여부(boolean)를 돌려준다(↑↓↵Esc 를 팝업이 처리하면 true).
 */
export interface PostLinkSuggestionController {
  onStart: (props: SuggestionProps<PostLinkItem>) => void;
  onUpdate: (props: SuggestionProps<PostLinkItem>) => void;
  onKeyDown: (props: SuggestionKeyDownProps) => boolean;
  onExit: () => void;
}

export interface PostLinkSuggestionOptions {
  /** React 팝업 컨트롤러. BodyEditor 가 주입한다. */
  controller: PostLinkSuggestionController | null;
}

export const postLinkSuggestionPluginKey = new PluginKey("postLinkSuggestion");

export const PostLinkSuggestion = Extension.create<PostLinkSuggestionOptions>({
  name: "postLinkSuggestion",

  addOptions() {
    return { controller: null };
  },

  addProseMirrorPlugins() {
    // 이 확장 인스턴스의 options 를 캡처(configure 로 주입된 controller 를 호출 시점에 읽음).
    const { options } = this;

    const suggestion: Omit<SuggestionOptions<PostLinkItem>, "editor"> = {
      pluginKey: postLinkSuggestionPluginKey,
      char: "[",
      // `[[` 두 글자 트리거 — 레퍼런스 getCaretQuery 의 정규식과 동형.
      // suggestion 은 매 입력마다 캐럿 직전 텍스트로 이 매처를 호출한다.
      findSuggestionMatch: ({ $position }) => {
        const from = $position.parent.isTextblock
          ? Math.max(0, $position.parentOffset)
          : 0;
        const text = $position.parent.textBetween(
          0,
          from,
          undefined,
          "￼",
        );
        const match = text.match(/\[\[([^[\]\n]*)$/);
        if (!match) return null;
        const start = $position.start() + (match.index ?? 0);
        const end = $position.pos;
        return {
          range: { from: start, to: end },
          query: match[1],
          text: match[0],
        };
      },
      // 코드 컨텍스트(code 마크·codeBlock)에서는 트리거 금지 — 코드 안에 내부링크 마크가
      // 끼지 않도록. 기본 allow 는 ()=>true 라 pre/code 안에서도 팝업이 떠 버린다.
      allow: ({ state, range }) => {
        const $from = state.doc.resolve(range.from);
        // codeBlock(또는 code 그룹) 노드 안인지.
        if ($from.parent.type.spec.code) return false;
        // inline code 마크가 걸린 위치인지(스키마에 code 마크가 있을 때만).
        const codeMark = state.schema.marks.code;
        if (codeMark && codeMark.isInSet($from.marks())) return false;
        return true;
      },
      // 검색은 React 쪽에서 query 로 수행하므로 여기선 빈 배열(팝업이 직접 fetch).
      items: () => [],
      // 선택 시 마크 삽입 — 트리거 텍스트 범위를 제목+post-link 링크로 치환.
      command: ({ editor, range, props }) => {
        const { slug, title } = props;
        editor
          .chain()
          .focus()
          // 트리거 텍스트(`[[질의`)를 제거.
          .deleteRange(range)
          // 제목 텍스트 삽입 후 그 범위에 내부 링크 마크 적용 + 끝에 공백.
          .insertContent([
            {
              type: "text",
              text: title,
              marks: [
                {
                  type: "link",
                  attrs: {
                    href: `/posts/${slug}`,
                    class: "post-link",
                    dataInternal: "",
                    target: null,
                    rel: null,
                  },
                },
              ],
            },
            { type: "text", text: " " },
          ])
          .run();
      },
      render: () => ({
        onStart: (props) => options.controller?.onStart(props),
        onUpdate: (props) => options.controller?.onUpdate(props),
        onKeyDown: (props) => options.controller?.onKeyDown(props) ?? false,
        onExit: () => options.controller?.onExit(),
      }),
    };

    return [Suggestion({ editor: this.editor, ...suggestion })];
  },
});
