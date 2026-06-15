/*
 * 라이브러리 사이드 패널 (M13 — editor-media.html L374 #media-panel).
 *
 * 이 글 본문에 삽입된 이미지의 컴팩트 그리드 + 개수 배지 + "라이브러리 열기" 버튼.
 * 비면 "이 글에 삽입된 이미지가 없습니다". 상태는 MediaContext(BodyEditor publish)에서 읽는다.
 */
"use client";

import { Panel } from "./Panel";
import { useMedia } from "./media-context";
import { MediaCompactGrid } from "./MediaLibrary";
import { IconLibrary, IconImage } from "./editor-icons";

export function MediaPanel() {
  const media = useMedia();
  const count = media.docMedia.length;

  return (
    <Panel
      title="라이브러리"
      icon={<IconLibrary width={17} height={17} />}
      defaultOpen
      headerExtra={count > 0 ? <span className="media-head-badge">{count}</span> : undefined}
    >
      {count > 0 ? (
        <MediaCompactGrid media={media.docMedia} onOpen={() => media.openLibrary("doc")} />
      ) : (
        <div className="media-doc-empty">이 글에 삽입된 이미지가 없습니다.</div>
      )}
      <button type="button" className="btn block" onClick={() => media.openLibrary("all")}>
        <IconImage />
        라이브러리 열기
      </button>
    </Panel>
  );
}
