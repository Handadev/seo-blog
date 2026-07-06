/*
 * 본문 TipTap 에디터 (M6 — T6.20, screen-spec §5.4.2).
 *
 * 툴바(굵게·기울임·H2·인용·목록·링크·이미지·CTA·임베드·콜아웃) + ProseMirror 본문.
 * HTML 저장/로드: editor.getHTML() / setContent. 본문 영역은 레퍼런스 .tt-body 클래스
 * 를 그대로 입혀 공개 .prose 와 시각 정합(WYSIWYG)에 근접시킨다.
 *
 * 링크: StarterKit 의 link 확장을 openOnClick:false 로 설정(편집 중 클릭 이동 방지),
 *       삽입 시 새 탭(target=_blank)·nofollow(기본 ON) 옵션을 모달에서 받는다.
 * 이미지: uploadImage 후 받은 body variant URL 을 본문에 삽입(alt 보존).
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import { TableRow } from "@tiptap/extension-table-row";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableCell } from "@tiptap/extension-table-cell";
import { TaskList } from "@tiptap/extension-task-list";
import { TaskItem } from "@tiptap/extension-task-item";
import type { AdminPostSummary, MediaItem } from "@/lib/admin";
import { useToast } from "@/components/admin";
import {
  IconLink,
  IconImage,
  IconQuote,
  IconList,
  IconOrderedList,
  IconCta,
  IconEmbed,
  IconCallout,
  IconPostLink,
  IconStrike,
  IconUnderline,
  IconHighlight,
  IconAlignLeft,
  IconAlignCenter,
  IconAlignRight,
  IconAlignJustify,
  IconTable,
  IconChecklist,
  IconLibrary,
  IconRowAdd,
  IconRowDel,
  IconColAdd,
  IconColDel,
  IconTrash,
  IconHeaderRow,
  IconHeaderCol,
} from "./editor-icons";
import {
  CtaBlock,
  EmbedBlock,
  CalloutBlock,
  toEmbedSrc,
  type CtaColor,
  type CtaSize,
  type CtaWidth,
} from "./nodes";
import { TableClean } from "./table-ext";
import { Figure } from "./figure-ext";
import { PostLink } from "./post-link";
import { RawHtml } from "./raw-html";
import {
  PostLinkSuggestion,
  type PostLinkSuggestionController,
} from "./post-link-suggestion";
import {
  LinkModal,
  CtaModal,
  EmbedModal,
  RawHtmlModal,
  type CtaSubmit,
  type LinkSubmit,
  type LinkModalState,
  type CtaModalState,
} from "./EditorModals";
import {
  PostSearchModal,
  PostLinkPopup,
  type PostLinkPopupState,
} from "./PostLinkUI";
import { useMediaLibrary, type MediaUploadInput } from "./use-media-library";
import { LibraryModal, MediaUploadModal, MediaDeleteModal } from "./MediaLibrary";
import type { MediaController } from "./media-context";

/** 허용 이미지 MIME(api 5.2 / security §7 정합) — JPG·PNG·WebP·AVIF·GIF. */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const IMAGE_ACCEPT = IMAGE_TYPES.join(",");
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

export interface BodyEditorProps {
  /** 초기 HTML(편집 로드). */
  value: string;
  /** 본문 변경 시 HTML 콜백(자동저장·dirty 추적). */
  onChange: (html: string) => void;
  /**
   * 미디어 컨트롤러 publish(M13) — 사이드 패널(MediaPanel, SidePanels 내부)이 같은 라이브러리
   * 상태를 공유하도록 PostEditor 가 받아 MediaContext.Provider 로 내려보낸다. 옵셔널.
   */
  onMediaController?: (c: MediaController) => void;
}

export function BodyEditor({ value, onChange, onMediaController }: BodyEditorProps) {
  const { toast } = useToast();
  // 링크·CTA 모달은 상태 객체(null=닫힘)로 신규 삽입/기존 재편집을 함께 표현한다.
  const [linkState, setLinkState] = useState<LinkModalState | null>(null);
  const [ctaState, setCtaState] = useState<CtaModalState | null>(null);
  const [embedOpen, setEmbedOpen] = useState(false);
  // raw HTML 블록(M25) 삽입·편집 모달. 편집 모드 판정은 열 때 editor.isActive("rawHtml").
  const [rawHtmlOpen, setRawHtmlOpen] = useState(false);
  // 라이브러리 모달(초기 탭)·업로드 모달·삭제 확인.
  const [libraryTab, setLibraryTab] = useState<"all" | "doc" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  // "내 글" 검색 모달(① 툴바) 열림 상태.
  const [searchOpen, setSearchOpen] = useState(false);
  // `[[` 인라인 팝업(② 트리거) 상태 — null 이면 닫힘.
  const [popup, setPopup] = useState<PostLinkPopupState | null>(null);
  // 팝업이 등록하는 키 핸들러(suggestion onKeyDown → 팝업의 ↑↓↵).
  const popupKeyRef = useRef<((e: KeyboardEvent) => boolean) | null>(null);
  // onChange 를 ref 로 잡아 editor 재생성 없이 최신 콜백 사용(effect 에서 동기화).
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // suggestion 생명주기 → React 팝업 상태 브리지. command 는 매 onStart/onUpdate 에
  // 최신 props.command 로 교체된다(트리거 텍스트 범위를 마크로 치환).
  const controller = useMemo<PostLinkSuggestionController>(
    () => ({
      onStart: (props) =>
        setPopup({
          query: props.query,
          clientRect: props.clientRect,
          onCommand: props.command,
        }),
      onUpdate: (props) =>
        setPopup({
          query: props.query,
          clientRect: props.clientRect,
          onCommand: props.command,
        }),
      onKeyDown: ({ event }) => {
        if (event.key === "Escape") {
          setPopup(null);
          return true;
        }
        return popupKeyRef.current?.(event) ?? false;
      },
      onExit: () => setPopup(null),
    }),
    [],
  );

  const editor = useEditor({
    immediatelyRender: false, // Next SSR — 하이드레이션 불일치 방지.
    extensions: [
      StarterKit.configure({
        // H2 만 사용(레퍼런스 툴바). 코드블록·HR 등은 유지하되 툴바엔 노출 안 함.
        heading: { levels: [2, 3] },
        // StarterKit 의 link 를 끄고 PostLink(class·data-internal 왕복)로 대체.
        link: false,
      }),
      PostLink.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: "noopener noreferrer nofollow" },
      }),
      // controller 는 useMemo 로 안정적이며, 내부 popupKeyRef 는 suggestion onKeyDown
      // (이벤트 시점)에서만 읽힌다 — 렌더 중 ref 접근이 아니므로 안전.
      // eslint-disable-next-line react-hooks/refs
      PostLinkSuggestion.configure({ controller }),
      // 본문 이미지 = 커스텀 Figure 노드(figure.tt-figure>img+figcaption, M13-D2/D3).
      // 기본 Image 도 등록 유지 — 과거 본문(plain <img>)·붙여넣기 라운드트립 호환(D6 백필 없음).
      Figure.configure({}),
      Image.configure({ inline: false, HTMLAttributes: { loading: "lazy" } }),
      // 밑줄 <u> 는 StarterKit 가 이미 포함(toggleUnderline 제공). 형광펜 <mark>(멀티컬러 OFF — 단색 mark 만).
      Highlight.configure({ multicolor: false }),
      // 정렬 — 출력은 style="text-align:…"(기본). 결정 M12-1: 살균이 4값만 통과.
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      // 표 — TableClean(renderHTML 에서 colgroup·style 제거, 계약 정합). resizable:false 로
      // 컬럼 리사이즈 비활성(colwidth 미생성). class="tt-table" 부여(WYSIWYG 스타일).
      TableClean.configure({ resizable: false, HTMLAttributes: { class: "tt-table" } }),
      TableRow,
      TableHeader,
      TableCell,
      // 체크박스 목록 — <ul class="task-list"><li class="task-item" data-checked>.
      // 에디터에선 기본 input 체크박스로 상호작용, 발행 시 살균이 input/label 제거 후
      // 공개 .prose 가 data-checked 로 CSS 체크박스 렌더(결정 M12-2).
      //
      // parseHTML 오버라이드(class 매처 추가): 저장된 본문은 살균으로 data-type 이 제거되고
      // <ul class="task-list">·<li class="task-item" data-checked> 만 남는다(계약). TaskList/
      // TaskItem 기본 parseHTML 은 [data-type] 으로만 매칭하므로, 그 마크업을 다시 편집 열면
      // 일반 불릿목록으로 파싱돼 체크상태·노드타입이 소실된다(매 편집마다 열화). class 매처를
      // 추가해 저장본을 taskList/taskItem 으로 복원한다(checked 속성은 data-checked 를 읽으므로
      // 그대로 보존). data-type 매처도 함께 둬 신규 작성·붙여넣기 본문과의 왕복도 유지한다.
      // class 매처는 StarterKit bulletList/listItem(기본 priority 50) 보다 먼저 ul/li 를
      // 선점해야 한다 — priority 60. (priority 가 낮으면 일반 불릿목록으로 파싱돼 stray
      // 빈 <ul> 이 끼고 체크상태가 소실된다. 라운드트립 테스트로 확인.)
      TaskList.extend({
        parseHTML() {
          return [
            { tag: "ul.task-list", priority: 60 },
            { tag: `ul[data-type="${this.name}"]` },
          ];
        },
      }).configure({ HTMLAttributes: { class: "task-list" } }),
      TaskItem.extend({
        parseHTML() {
          return [
            { tag: "li.task-item", priority: 60 },
            { tag: `li[data-type="${this.name}"]`, priority: 51 },
          ];
        },
      }).configure({ HTMLAttributes: { class: "task-item" }, nested: true }),
      CtaBlock,
      EmbedBlock,
      CalloutBlock,
      // 관리자 raw HTML 블록(M25) — 자유 HTML/CSS. <div class="raw-html"> 직렬화, JS 는 살균 제거.
      RawHtml,
    ],
    content: value || "",
    editorProps: {
      attributes: { class: "tt-body", spellcheck: "false" },
    },
    onUpdate: ({ editor }) => {
      onChangeRef.current(editor.getHTML());
    },
  });

  // 외부에서 value 가 바뀌면(예: 편집 로드 비동기 완료) 본문 동기화.
  // 사용자가 입력 중인 내용을 덮어쓰지 않도록 현재 HTML 과 다를 때만 반영한다.
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (value && value !== current) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
    // value 가 ""(신규)인데 에디터에 내용이 있으면 비우지 않는다(작성 중 보호).
  }, [value, editor]);

  // ── 미디어 라이브러리(M13) — DB 목록·본문 사용 추적·삽입/삭제/업로드 ──────────
  const lib = useMediaLibrary(editor);

  // 업로드 모달 제출 — 검증 후 업로드(본문 figure 삽입은 훅이 수행). 성공 시 true(모달 닫힘).
  const handleUpload = useCallback(
    async (input: MediaUploadInput): Promise<boolean> => {
      if (!IMAGE_TYPES.includes(input.file.type)) {
        toast("JPG·PNG·WebP·AVIF·GIF 만 업로드할 수 있습니다", "err");
        return false;
      }
      if (input.file.size > MAX_IMAGE_BYTES) {
        toast("이미지는 최대 10MB 까지 가능합니다", "err");
        return false;
      }
      const m = await lib.upload(input, "body");
      return m != null;
    },
    [lib, toast],
  );

  // 삭제 확인 → 실행(409 가드·본문 제거는 훅이 처리).
  const confirmDelete = useCallback(
    async (m: MediaItem) => {
      const ok = await lib.remove(m);
      if (ok) setDeleteTarget(null);
    },
    [lib],
  );

  // 사이드 패널(MediaPanel)에 publish 할 컨트롤러. lib 의 파생값이 바뀔 때마다 갱신.
  const mediaController = useMemo<MediaController>(
    () => ({
      usedUrls: lib.usedUrls,
      docMedia: lib.docMedia,
      openLibrary: (tab) => setLibraryTab(tab ?? "all"),
      locate: lib.locate,
    }),
    [lib.usedUrls, lib.docMedia, lib.locate],
  );
  useEffect(() => {
    onMediaController?.(mediaController);
  }, [mediaController, onMediaController]);

  // ── 링크 모달 열기(툴바 🔗) — 캐럿이 링크 위면 편집 모드(현재 값 채움), 아니면 신규. ──
  // 편집 모드에선 extendMarkRange 로 링크 전체를 선택해 저장·변환·제거의 대상 범위를 확정한다.
  const openLinkModal = useCallback(() => {
    if (!editor) return;
    if (editor.isActive("link")) {
      editor.chain().focus().extendMarkRange("link").run();
      const attrs = editor.getAttributes("link");
      const cls = (attrs.class as string | null) ?? "";
      const rel = (attrs.rel as string | null) ?? "";
      const isInternal =
        cls.split(/\s+/).includes("post-link") || attrs.dataInternal != null;
      const { from, to } = editor.state.selection;
      setLinkState({
        text: editor.state.doc.textBetween(from, to),
        href: (attrs.href as string | null) ?? "",
        newTab: attrs.target === "_blank",
        nofollow: rel.split(/\s+/).includes("nofollow"),
        isInternal,
        editing: true,
      });
    } else {
      const { from, to } = editor.state.selection;
      setLinkState({
        text: editor.state.doc.textBetween(from, to),
        href: "",
        newTab: true,
        nofollow: true, // 기본 ON(X-31 광고·제휴 권장).
        isInternal: false,
        editing: false,
      });
    }
  }, [editor]);

  // ── 링크 삽입/편집 적용 ──────────────────────────────────────
  // 선택 영역(신규=선택 텍스트 / 편집=extendMarkRange 로 확장된 링크 전체)을 텍스트+마크로 교체한다.
  // 내부 글 링크(post-link)는 rel·target 없이 class·data-internal 을 보존(SEO — 내부링크 nofollow 부적절).
  const applyLink = useCallback(
    (v: LinkSubmit) => {
      if (!editor) return;
      const label = v.text || v.href;
      const mark = v.isInternal
        ? {
            type: "link",
            attrs: {
              href: v.href,
              class: "post-link",
              dataInternal: "",
              target: null,
              rel: null,
            },
          }
        : {
            type: "link",
            attrs: {
              href: v.href,
              class: null,
              dataInternal: null,
              target: v.newTab ? "_blank" : null,
              rel: ["noopener", "noreferrer", v.nofollow ? "nofollow" : ""]
                .filter(Boolean)
                .join(" "),
            },
          };
      editor
        .chain()
        .focus()
        .insertContent({ type: "text", text: label, marks: [mark] })
        .run();
      setLinkState(null);
    },
    [editor],
  );

  // ── 링크 제거(마크만 해제, 텍스트 보존) ──────────────────────
  const removeLink = useCallback(() => {
    editor?.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkState(null);
  }, [editor]);

  // ── 링크 → CTA 버튼 변환 ─────────────────────────────────────
  // 선택된 링크(extendMarkRange 로 확장됨)를 삭제하고 그 자리에 CTA 블록을 삽입한다.
  // 내부 글 링크의 상대경로 href(/posts/{slug}) 는 살균 게이트 통과(a.btn·상대경로 허용).
  const convertLinkToCta = useCallback(
    (v: LinkSubmit) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .deleteSelection()
        .setCtaBlock({
          label: v.text || "자세히 보기",
          href: v.href,
          nofollow: v.isInternal ? false : v.nofollow,
        })
        .run();
      setLinkState(null);
      toast("버튼으로 변환되었습니다");
    },
    [editor, toast],
  );

  // ── CTA 모달 열기(툴바) — 캐럿이 CTA 노드면 편집 모드(현재 값 채움), 아니면 신규. ──
  const openCtaModal = useCallback(() => {
    if (!editor) return;
    if (editor.isActive("ctaBlock")) {
      const a = editor.getAttributes("ctaBlock");
      setCtaState({
        label: (a.label as string | undefined) ?? "자세히 보기",
        href: (a.href as string | undefined) ?? "",
        color: (a.color as CtaColor | undefined) ?? "accent",
        size: (a.size as CtaSize | undefined) ?? "md",
        width: (a.width as CtaWidth | undefined) ?? "auto",
        nofollow: (a.nofollow as boolean | undefined) ?? true,
        editing: true,
      });
    } else {
      setCtaState({
        label: "자세히 보기",
        href: "",
        color: "accent",
        size: "md",
        width: "auto",
        nofollow: true,
        editing: false,
      });
    }
  }, [editor]);

  // ── CTA 버튼 삽입/편집 적용(프리셋 색·크기 포함, M19.6) ────────
  const applyCta = useCallback(
    (v: CtaSubmit) => {
      if (!editor) return;
      if (ctaState?.editing) {
        editor.chain().focus().updateCtaBlock(v).run();
      } else {
        editor.chain().focus().setCtaBlock(v).run();
      }
      setCtaState(null);
    },
    [editor, ctaState],
  );

  // ── 임베드 삽입(URL → 화이트리스트 embed src) ───────────────
  const applyEmbed = useCallback(
    (url: string) => {
      const ok = editor?.chain().focus().setEmbedBlock({ url }).run();
      if (ok === false) {
        toast("지원하지 않는 임베드 URL 입니다", "err");
        return;
      }
      setEmbedOpen(false);
    },
    [editor, toast],
  );

  // ── raw HTML 블록 삽입/편집(M25) ─────────────────────────────
  // 선택된 노드가 rawHtml 이면 내용 갱신(편집), 아니면 캐럿 위치에 새 블록 삽입.
  const applyRawHtml = useCallback(
    (html: string) => {
      if (!editor) return;
      if (editor.isActive("rawHtml")) {
        editor.chain().focus().updateRawHtml({ html }).run();
      } else {
        editor.chain().focus().setRawHtml({ html }).run();
      }
      setRawHtmlOpen(false);
    },
    [editor],
  );

  // ── 내부 글 링크 삽입(① 툴바 모달 선택) ───────────────────────
  // 현재 캐럿 위치에 <a class="post-link" href="/posts/{slug}" data-internal>제목</a> + 공백.
  const insertPostLink = useCallback(
    (post: AdminPostSummary) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: "text",
            text: post.title,
            marks: [
              {
                type: "link",
                attrs: {
                  href: `/posts/${post.slug}`,
                  class: "post-link",
                  dataInternal: "",
                  target: null,
                  rel: null,
                },
              },
            ],
          },
          { type: "text", text: " " },
        ])
        .run();
      setSearchOpen(false);
      const label = post.title.length > 16 ? `${post.title.slice(0, 16)}…` : post.title;
      toast(`“${label}” 내부 링크 삽입됨`);
    },
    [editor, toast],
  );

  if (!editor) {
    return <div className="tt-body" style={{ minHeight: 380 }} aria-busy />;
  }

  return (
    <div>
      <Toolbar
        editor={editor}
        onLink={openLinkModal}
        onInsertPost={() => setSearchOpen(true)}
        onImage={() => setUploadOpen(true)}
        onLibrary={() => setLibraryTab("all")}
        onCta={openCtaModal}
        onEmbed={() => setEmbedOpen(true)}
        onRawHtml={() => setRawHtmlOpen(true)}
      />
      <EditorContent editor={editor} />

      <PostSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onPick={insertPostLink}
      />
      <PostLinkPopup state={popup} keyHandlerRef={popupKeyRef} />

      <LinkModal
        state={linkState}
        onClose={() => setLinkState(null)}
        onSubmit={applyLink}
        onRemove={removeLink}
        onConvertToCta={convertLinkToCta}
      />

      {/* M13 미디어 라이브러리 — 라이브러리·업로드·삭제 모달. */}
      <LibraryModal
        open={libraryTab !== null}
        onClose={() => setLibraryTab(null)}
        lib={lib}
        initialTab={libraryTab ?? "all"}
        onRequestUpload={() => {
          setLibraryTab(null);
          setUploadOpen(true);
        }}
        onRequestDelete={(m) => setDeleteTarget(m)}
      />
      <MediaUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        accept={IMAGE_ACCEPT}
        onUpload={handleUpload}
      />
      <MediaDeleteModal
        target={deleteTarget}
        usedHere={deleteTarget ? lib.usedUrls.has(deleteTarget.url) : false}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <CtaModal state={ctaState} onClose={() => setCtaState(null)} onSubmit={applyCta} />
      <EmbedModal
        open={embedOpen}
        onClose={() => setEmbedOpen(false)}
        validate={toEmbedSrc}
        onSubmit={applyEmbed}
      />
      <RawHtmlModal
        open={rawHtmlOpen}
        onClose={() => setRawHtmlOpen(false)}
        editing={editor.isActive("rawHtml")}
        initialHtml={
          editor.isActive("rawHtml")
            ? ((editor.getAttributes("rawHtml").html as string) ?? "")
            : ""
        }
        onSubmit={applyRawHtml}
      />
    </div>
  );
}

/** TipTap 툴바 — active 상태는 editor.isActive 로 반영. */
function Toolbar({
  editor,
  onLink,
  onInsertPost,
  onImage,
  onLibrary,
  onCta,
  onEmbed,
  onRawHtml,
}: {
  editor: Editor;
  onLink: () => void;
  onInsertPost: () => void;
  onImage: () => void;
  onLibrary: () => void;
  onCta: () => void;
  onEmbed: () => void;
  onRawHtml: () => void;
}) {
  // isActive 는 트랜잭션마다 바뀌므로 강제 리렌더 트리거(간단 카운터).
  const [, force] = useState(0);
  useEffect(() => {
    const update = () => force((n) => n + 1);
    editor.on("transaction", update);
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("transaction", update);
      editor.off("selectionUpdate", update);
    };
  }, [editor]);

  const btn = (active: boolean, title: string, onClick: () => void, child: React.ReactNode) => (
    <button
      type="button"
      className={`tt-btn${active ? " on" : ""}`}
      title={title}
      aria-label={title}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()} // 포커스 유지(선택 보존).
      onClick={onClick}
    >
      {child}
    </button>
  );

  const inTable = editor.isActive("table");

  return (
    <div className="tt-toolbar" role="toolbar" aria-label="서식">
      {btn(editor.isActive("bold"), "굵게", () => editor.chain().focus().toggleBold().run(), <b>B</b>)}
      {btn(editor.isActive("italic"), "기울임", () => editor.chain().focus().toggleItalic().run(), <i>I</i>)}
      {btn(editor.isActive("underline"), "밑줄", () => editor.chain().focus().toggleUnderline().run(), <IconUnderline />)}
      {btn(editor.isActive("strike"), "취소선", () => editor.chain().focus().toggleStrike().run(), <IconStrike />)}
      {btn(editor.isActive("highlight"), "형광펜", () => editor.chain().focus().toggleHighlight().run(), <IconHighlight />)}
      <span className="tt-sep" />
      {btn(
        editor.isActive("heading", { level: 2 }),
        "제목 1 (H2)",
        () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        <>H<sub style={{ fontSize: 9 }}>2</sub></>,
      )}
      {btn(
        editor.isActive("heading", { level: 3 }),
        "제목 2 (H3)",
        () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
        <>H<sub style={{ fontSize: 9 }}>3</sub></>,
      )}
      {btn(editor.isActive("blockquote"), "인용", () => editor.chain().focus().toggleBlockquote().run(), <IconQuote />)}
      {btn(editor.isActive("bulletList"), "목록", () => editor.chain().focus().toggleBulletList().run(), <IconList />)}
      {btn(editor.isActive("orderedList"), "순서 목록", () => editor.chain().focus().toggleOrderedList().run(), <IconOrderedList />)}
      {btn(editor.isActive("taskList"), "체크박스 목록", () => editor.chain().focus().toggleTaskList().run(), <IconChecklist />)}
      <span className="tt-sep" />
      {btn(editor.isActive({ textAlign: "left" }), "왼쪽 정렬", () => editor.chain().focus().setTextAlign("left").run(), <IconAlignLeft />)}
      {btn(editor.isActive({ textAlign: "center" }), "가운데 정렬", () => editor.chain().focus().setTextAlign("center").run(), <IconAlignCenter />)}
      {btn(editor.isActive({ textAlign: "right" }), "오른쪽 정렬", () => editor.chain().focus().setTextAlign("right").run(), <IconAlignRight />)}
      {btn(editor.isActive({ textAlign: "justify" }), "양쪽 정렬", () => editor.chain().focus().setTextAlign("justify").run(), <IconAlignJustify />)}
      <span className="tt-sep" />
      {btn(editor.isActive("link"), "링크", onLink, <IconLink />)}
      <button
        type="button"
        className="tt-btn tt-labeled"
        title="내가 발행한 글 삽입 · 본문에서 [[ 입력으로도 가능합니다"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onInsertPost}
      >
        <IconPostLink />
      </button>
      {btn(false, "이미지 업로드", onImage, <IconImage />)}
      {btn(false, "라이브러리 · 첨부 이미지 관리", onLibrary, <IconLibrary />)}
      {btn(
        false,
        "표 삽입 (3×3)",
        () =>
          editor
            .chain()
            .focus()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run(),
        <IconTable />,
      )}
      <span className="tt-sep" />
      {btn(editor.isActive("ctaBlock"), "버튼(CTA)", onCta, <IconCta />)}
      {btn(false, "임베드", onEmbed, <IconEmbed />)}
      {btn(false, "콜아웃(제휴 고지)", () => editor.chain().focus().setCalloutBlock().run(), <IconCallout />)}
      {btn(
        editor.isActive("rawHtml"),
        "HTML 블록 (자유 HTML/CSS · JS 제외)",
        onRawHtml,
        <span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 800 }}>{"</>"}</span>,
      )}

      {/* 표 안에 캐럿이 있을 때만 행·열 조작 버튼 노출. */}
      {inTable && (
        <>
          <span className="tt-sep" />
          {btn(false, "헤더 행 토글", () => editor.chain().focus().toggleHeaderRow().run(), <IconHeaderRow />)}
          {btn(false, "헤더 열 토글", () => editor.chain().focus().toggleHeaderColumn().run(), <IconHeaderCol />)}
          <span className="tt-sep" />
          {btn(false, "행 추가", () => editor.chain().focus().addRowAfter().run(), <IconRowAdd />)}
          {btn(false, "행 삭제", () => editor.chain().focus().deleteRow().run(), <IconRowDel />)}
          {btn(false, "열 추가", () => editor.chain().focus().addColumnAfter().run(), <IconColAdd />)}
          {btn(false, "열 삭제", () => editor.chain().focus().deleteColumn().run(), <IconColDel />)}
          {btn(false, "표 삭제", () => editor.chain().focus().deleteTable().run(), <IconTrash />)}
        </>
      )}
    </div>
  );
}
