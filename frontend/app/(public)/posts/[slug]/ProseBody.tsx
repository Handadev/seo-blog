/*
 * 본문 HTML 렌더 격리 컴포넌트 (security-spec §6.2 — 2차 정제).
 *
 * 백엔드가 1차 살균한 신뢰 HTML(TipTap 산출)을 받지만, 여기서 한 번 더
 * isomorphic-dompurify 로 정제한 뒤에만 dangerouslySetInnerHTML 로 주입한다.
 * 프로젝트에서 dangerouslySetInnerHTML 을 쓰는 유일한 지점으로 격리한다(§6.2).
 * 서버 컴포넌트 — isomorphic-dompurify 는 SSR 시 jsdom 으로 동작한다.
 */
import DOMPurify from "isomorphic-dompurify";

/**
 * prose 본문 — 살균된 HTML 만 주입. 빈 본문이면 아무것도 렌더하지 않는다.
 * className 기본값은 글 본문용 "prose". 법적/시스템 페이지는 .legal-page 가 타이포를
 * 전담하므로 중립 래퍼 클래스를 넘겨 .prose 규칙 충돌을 피한다(M21.2).
 */
export function ProseBody({
  html,
  className = "prose",
}: {
  html: string;
  className?: string;
}) {
  if (!html) return null;
  const clean = DOMPurify.sanitize(html);
  return (
    <div className={className} dangerouslySetInnerHTML={{ __html: clean }} />
  );
}
