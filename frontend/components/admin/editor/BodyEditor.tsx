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

import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { uploadApi, AdminApiError } from "@/lib/admin";
import { useToast } from "@/components/admin";
import {
  IconLink,
  IconImage,
  IconQuote,
  IconList,
  IconCta,
  IconEmbed,
  IconCallout,
} from "./editor-icons";
import { CtaBlock, EmbedBlock, CalloutBlock, toEmbedSrc } from "./nodes";
import { LinkModal, ImageModal, CtaModal, EmbedModal } from "./EditorModals";

/** 허용 이미지 MIME(api 5.2 / security §7 정합) — JPG·PNG·WebP·GIF. */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

export interface BodyEditorProps {
  /** 초기 HTML(편집 로드). */
  value: string;
  /** 본문 변경 시 HTML 콜백(자동저장·dirty 추적). */
  onChange: (html: string) => void;
}

export function BodyEditor({ value, onChange }: BodyEditorProps) {
  const { toast } = useToast();
  const [linkOpen, setLinkOpen] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [ctaOpen, setCtaOpen] = useState(false);
  const [embedOpen, setEmbedOpen] = useState(false);
  // onChange 를 ref 로 잡아 editor 재생성 없이 최신 콜백 사용(effect 에서 동기화).
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false, // Next SSR — 하이드레이션 불일치 방지.
    extensions: [
      StarterKit.configure({
        // H2 만 사용(레퍼런스 툴바). 코드블록·HR 등은 유지하되 툴바엔 노출 안 함.
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: { rel: "noopener noreferrer nofollow" },
        },
      }),
      Image.configure({ inline: false, HTMLAttributes: { loading: "lazy" } }),
      CtaBlock,
      EmbedBlock,
      CalloutBlock,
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

  // ── 이미지 업로드(모달·드롭존 공용) ─────────────────────────────
  const doUpload = useCallback(
    async (file: File, alt: string) => {
      if (!IMAGE_TYPES.includes(file.type)) {
        toast("JPG·PNG·WebP·GIF 만 업로드할 수 있습니다", "err");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast("이미지는 최대 10MB 까지 가능합니다", "err");
        return;
      }
      try {
        const res = await uploadApi.uploadImage(file, alt);
        editor
          ?.chain()
          .focus()
          .setImage({ src: res.variants.body || res.url, alt: res.alt || alt })
          .run();
        setImageOpen(false);
        toast("이미지가 삽입되었습니다");
      } catch (err) {
        const msg =
          err instanceof AdminApiError ? err.message : "이미지 업로드 실패";
        toast(msg, "err");
      }
    },
    [editor, toast],
  );

  // ── 링크 삽입 ───────────────────────────────────────────────
  const applyLink = useCallback(
    (opts: { text: string; href: string; newTab: boolean; nofollow: boolean }) => {
      if (!editor) return;
      const rel = ["noopener", "noreferrer", opts.nofollow ? "nofollow" : ""]
        .filter(Boolean)
        .join(" ");
      const attrs = {
        href: opts.href,
        target: opts.newTab ? "_blank" : null,
        rel,
      };
      const { from, to, empty } = editor.state.selection;
      if (empty) {
        // 선택이 없으면 표시 텍스트를 삽입한 뒤 그 범위에 링크를 입힌다.
        const label = opts.text || opts.href;
        editor
          .chain()
          .focus()
          .insertContent(label)
          .setTextSelection({ from, to: from + label.length })
          .setLink(attrs)
          .run();
      } else {
        editor.chain().focus().extendMarkRange("link").setLink(attrs).run();
        if (opts.text) {
          editor.chain().focus().insertContentAt({ from, to }, opts.text).run();
        }
      }
      setLinkOpen(false);
    },
    [editor],
  );

  // ── CTA 버튼 삽입 ───────────────────────────────────────────
  const applyCta = useCallback(
    (v: { label: string; href: string }) => {
      editor?.chain().focus().setCtaBlock(v).run();
      setCtaOpen(false);
    },
    [editor],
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

  if (!editor) {
    return <div className="tt-body" style={{ minHeight: 380 }} aria-busy />;
  }

  return (
    <div>
      <Toolbar
        editor={editor}
        onLink={() => setLinkOpen(true)}
        onImage={() => setImageOpen(true)}
        onCta={() => setCtaOpen(true)}
        onEmbed={() => setEmbedOpen(true)}
      />
      <EditorContent editor={editor} />

      <LinkModal
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        defaultText={editor.state.doc.textBetween(
          editor.state.selection.from,
          editor.state.selection.to,
        )}
        onSubmit={applyLink}
      />
      <ImageModal
        open={imageOpen}
        onClose={() => setImageOpen(false)}
        onUpload={doUpload}
        accept={IMAGE_TYPES.join(",")}
      />
      <CtaModal open={ctaOpen} onClose={() => setCtaOpen(false)} onSubmit={applyCta} />
      <EmbedModal
        open={embedOpen}
        onClose={() => setEmbedOpen(false)}
        validate={toEmbedSrc}
        onSubmit={applyEmbed}
      />
    </div>
  );
}

/** TipTap 툴바 — active 상태는 editor.isActive 로 반영. */
function Toolbar({
  editor,
  onLink,
  onImage,
  onCta,
  onEmbed,
}: {
  editor: Editor;
  onLink: () => void;
  onImage: () => void;
  onCta: () => void;
  onEmbed: () => void;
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

  return (
    <div className="tt-toolbar" role="toolbar" aria-label="서식">
      {btn(editor.isActive("bold"), "굵게", () => editor.chain().focus().toggleBold().run(), <b>B</b>)}
      {btn(editor.isActive("italic"), "기울임", () => editor.chain().focus().toggleItalic().run(), <i>I</i>)}
      <span className="tt-sep" />
      {btn(
        editor.isActive("heading", { level: 2 }),
        "제목",
        () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        <>H<sub style={{ fontSize: 9 }}>2</sub></>,
      )}
      {btn(editor.isActive("blockquote"), "인용", () => editor.chain().focus().toggleBlockquote().run(), <IconQuote />)}
      {btn(editor.isActive("bulletList"), "목록", () => editor.chain().focus().toggleBulletList().run(), <IconList />)}
      <span className="tt-sep" />
      {btn(editor.isActive("link"), "링크", onLink, <IconLink />)}
      {btn(false, "이미지", onImage, <IconImage />)}
      <span className="tt-sep" />
      {btn(false, "버튼(CTA)", onCta, <IconCta />)}
      {btn(false, "임베드", onEmbed, <IconEmbed />)}
      {btn(false, "콜아웃(제휴 고지)", () => editor.chain().focus().setCalloutBlock().run(), <IconCallout />)}
    </div>
  );
}
