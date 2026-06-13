/*
 * JSON-LD <script> 서버 렌더 컴포넌트 (M4 — T4.2).
 *
 * jsonLdScript 로 이스케이프된 문자열을 dangerouslySetInnerHTML 로 주입한다.
 * 단일 객체 또는 배열(루트 WebSite+Organization) 모두 받는다. 서버 전용.
 */
import { jsonLdScript } from "./jsonld";

export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScript(data) }}
    />
  );
}
