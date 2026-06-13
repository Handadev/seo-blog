/*
 * 소유확인 메타 주입 — 서버 컴포넌트 (T7.12 · base_concept 11장 "메타태그 방식").
 *
 * 관리자가 site_setting 에 저장한 소유확인 <meta> 를 코드 배포 없이 공개 페이지 <head> 로 주입한다.
 * metaTag 는 백엔드(HtmlSanitizer.validateMetaTag)가 **단일 <meta> 로 검증·정규화한 신뢰 문자열**이다.
 * name/content(또는 property 등) 속성을 파싱해 실제 <meta> React 엘리먼트로 렌더 → React 가 <head> 로
 * 호이스트한다(SSR HTML 에 포함돼 검색엔진 크롤러가 읽음). 파싱 실패 시 해당 항목은 건너뛴다.
 *
 * 애널리틱스(GA4/Clarity)·임의 head/body 스크립트·AdSense 는 스크립트 실행이 필요하므로 별도 클라이언트
 * 컴포넌트(AnalyticsScripts·RawHtmlInjection)가 next/script·실행 가능한 주입으로 처리한다.
 */
import type { SiteVerificationEntry } from "@/lib/types";

/** <meta ...> 문자열에서 속성을 추출한다(신뢰 입력 전제, 단일 태그). 실패 시 빈 객체. */
function parseMetaAttrs(metaTag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  // name="..."  content="..."  property="..."  http-equiv="..." 등 key="value"/key='value' 매칭.
  const re = /([a-zA-Z][\w:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(metaTag)) !== null) {
    attrs[m[1].toLowerCase()] = m[3] ?? m[4] ?? "";
  }
  return attrs;
}

/** 소유확인 메타 묶음 — 순서대로 <meta> 렌더(React 가 <head> 호이스트). */
export function SiteVerificationMeta({
  entries,
}: {
  entries: SiteVerificationEntry[];
}) {
  return (
    <>
      {entries.map((entry, i) => {
        const attrs = parseMetaAttrs(entry.metaTag);
        // 최소 name(또는 property/http-equiv) + content 가 있어야 의미 있는 메타.
        const hasKey = "name" in attrs || "property" in attrs || "http-equiv" in attrs;
        if (!hasKey || !("content" in attrs)) return null;
        return (
          <meta
            key={`verify-${entry.provider}-${i}`}
            name={attrs.name}
            // property/http-equiv 는 표준 속성명으로 전달(name 과 공존 불가하면 한쪽만 채워짐).
            {...(attrs.property ? { property: attrs.property } : {})}
            {...(attrs["http-equiv"] ? { httpEquiv: attrs["http-equiv"] } : {})}
            content={attrs.content}
          />
        );
      })}
    </>
  );
}
