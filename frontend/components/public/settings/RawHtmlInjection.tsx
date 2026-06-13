"use client";
/*
 * 임의 신뢰 HTML 주입 — 클라이언트 컴포넌트 (T7.12 · base_concept 11장 head/body 커스텀 스크립트·AdSense).
 *
 * headScripts / bodyScripts / adsenseCode 는 관리자가 site_setting 에 저장한 **임의 HTML 스니펫**으로,
 * <script async src="...">(AdSense 등)·인라인 <script>·기타 태그를 포함할 수 있다.
 *
 * ⚠️ 핵심: innerHTML 로 주입한 <script> 는 브라우저가 **실행하지 않는다**. 따라서 스니펫을 파싱해 각 노드를
 * 재생성하고, <script> 는 새 엘리먼트로 만들어(src·속성·인라인 코드 복사) 대상(head/body)에 append → 실행시킨다.
 * 마운트 시 1회 주입하고 언마운트 시 자신이 넣은 노드만 제거한다(StrictMode 이중 마운트 안전).
 *
 * ⚠️ 보안: 주입 HTML 은 **SUPER_ADMIN 이 저장한 신뢰 코드** 전제다(저장 단계 검증·경고는 admin 화면 책임).
 * 임의 사용자 입력을 절대 이 컴포넌트로 흘리지 말 것. CSP(X-11)는 인프라 영역(이연).
 *
 * 클라이언트 주입이라 정적 캐시(레이아웃)를 깨지 않는다. SEO 영향 태그(메타)는 여기가 아니라
 * SiteVerificationMeta(서버 렌더)가 담당한다 — 여기엔 스크립트/추적/광고 같은 동작 코드만 넣는 전제.
 */
import { useEffect } from "react";

/** 스니펫 묶음을 target(head|body)에 실행 가능하게 주입한다. */
function injectInto(snippets: string[], target: "head" | "body"): () => void {
  const root = target === "head" ? document.head : document.body;
  const inserted: Node[] = [];
  const template = document.createElement("template");

  for (const snippet of snippets) {
    if (!snippet || !snippet.trim()) continue;
    template.innerHTML = snippet;
    // template.content 의 자식을 순회 — <script> 는 실행되도록 새로 만든다.
    for (const node of Array.from(template.content.childNodes)) {
      if (node.nodeName === "SCRIPT") {
        const src = node as HTMLScriptElement;
        const fresh = document.createElement("script");
        for (const attr of Array.from(src.attributes)) {
          fresh.setAttribute(attr.name, attr.value);
        }
        if (src.textContent) fresh.textContent = src.textContent;
        root.appendChild(fresh);
        inserted.push(fresh);
      } else {
        const clone = node.cloneNode(true);
        root.appendChild(clone);
        inserted.push(clone);
      }
    }
  }

  return () => {
    for (const n of inserted) {
      if (n.parentNode) n.parentNode.removeChild(n);
    }
  };
}

/** head 영역 신뢰 HTML 주입(AdSense 코드 → head 커스텀 스니펫). */
export function HeadRawInjection({
  adsenseCode,
  headScripts,
}: {
  adsenseCode: string | null;
  headScripts: string[];
}) {
  // 배열 identity 변화로 인한 불필요 재주입을 막기 위해 내용 기반 키로 의존성을 안정화한다.
  const key = JSON.stringify([adsenseCode, headScripts]);
  useEffect(() => {
    const snippets = [...(adsenseCode ? [adsenseCode] : []), ...headScripts];
    if (snippets.length === 0) return;
    return injectInto(snippets, "head");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

/** body 영역 신뢰 HTML 주입(body 커스텀 스니펫). */
export function BodyRawInjection({ bodyScripts }: { bodyScripts: string[] }) {
  const key = JSON.stringify(bodyScripts);
  useEffect(() => {
    if (bodyScripts.length === 0) return;
    return injectInto(bodyScripts, "body");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
