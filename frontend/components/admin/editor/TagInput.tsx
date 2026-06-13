/*
 * 태그 입력 (M6 — T6.20, 레퍼런스 .tag-input). Enter 로 pill 추가, ✕ 로 제거.
 * 즉석 생성 — 입력값을 그대로 tagNames 로 전송(PostWriteRequest.tagNames, 백엔드가 신규 생성).
 * 중복·빈 값은 무시. Backspace(빈 입력)로 마지막 pill 제거.
 */
"use client";

import { useState } from "react";

export function TagInput({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  const add = (raw: string) => {
    const name = raw.trim().replace(/^#/, "");
    if (!name) return;
    if (tags.some((t) => t.toLowerCase() === name.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...tags, name]);
    setDraft("");
  };

  const remove = (i: number) => onChange(tags.filter((_, idx) => idx !== i));

  return (
    <div className="tag-input">
      {tags.map((tag, i) => (
        <span className="tag-pill" key={`${tag}-${i}`}>
          #{tag}
          <span
            className="x"
            role="button"
            aria-label={`${tag} 제거`}
            onClick={() => remove(i)}
          >
            ✕
          </span>
        </span>
      ))}
      <input
        placeholder="태그 입력…"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && draft === "" && tags.length > 0) {
            remove(tags.length - 1);
          }
        }}
        onBlur={() => draft && add(draft)}
      />
    </div>
  );
}
