/*
 * 검색어 키워드 하이라이트 (T5.4 — screen-spec §4.5 "<mark> 키워드 하이라이트 제목").
 *
 * 결과 제목에서 검색어 q 와 일치하는 부분을 <mark> 로 감싼다. 정규식 특수문자가 든
 * 한글/영문 쿼리도 안전하도록 q 를 escape 한 뒤 대소문자 무시(i) 전역(g) 매칭한다.
 * q 가 비면 원문 그대로. 서버에서 직접 정규식 split 을 하면 dangerouslySetInnerHTML 가
 * 필요하므로, React 노드 배열로 안전하게 조립하는 client 컴포넌트로 둔다(XSS 회피).
 */
"use client";

import { Fragment } from "react";

/** 정규식 메타문자 escape — 사용자 입력 q 를 리터럴로 다룬다. */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function Highlight({ text, q }: { text: string; q?: string }) {
  const term = q?.trim();
  if (!term) return <>{text}</>;

  // 공백으로 나눈 각 토큰을 OR 로 묶어 부분 매칭(다단어 쿼리 대응). 빈 토큰 제거.
  const tokens = term
    .split(/\s+/)
    .filter(Boolean)
    .map(escapeRegExp);
  if (tokens.length === 0) return <>{text}</>;

  // split 용(전역) 과 매치 판정용(비전역)을 분리 — g 플래그 test 의 lastIndex 상태버그 회피.
  const splitRe = new RegExp(`(${tokens.join("|")})`, "gi");
  const matchRe = new RegExp(`^(?:${tokens.join("|")})$`, "i");
  const parts = text.split(splitRe);

  return (
    <>
      {parts.map((part, i) =>
        // split(캡처 그룹) 결과는 [평문, 매치, 평문, 매치, ...] 순. 매치 토큰만 <mark>.
        part && matchRe.test(part) ? (
          <mark key={i}>{part}</mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
