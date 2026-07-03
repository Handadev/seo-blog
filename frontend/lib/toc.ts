/*
 * 본문 자동 목차(M26) — 저장된 본문 HTML 의 H2/H3 를 읽어 목차 항목을 뽑고, 각 헤딩에 앵커 id 를 주입한다.
 *
 * 서버에서 실행(ISR 프리렌더 시점) — 헤딩 id 가 본문 HTML 에 포함된 채로 렌더되므로
 * 앵커 이동이 JS 없이도 동작하고 레이아웃 시프트가 없다(scrollspy·접기만 클라이언트 섬).
 * reference/assets/app.js 의 slugify·번호 규칙을 그대로 이식한다.
 *
 * 저장 본문 헤딩은 순수형(<h2>텍스트</h2>, 정렬 지정 시 style 만 추가) — id 는 여기서 부여한다.
 * 프론트 2차 살균(ProseBody 의 DOMPurify 기본 설정)은 id 를 보존한다(검증됨).
 */

export interface TocItem {
  id: string;
  /** 2 = H2(번호), 3 = H3(들여쓰기·점). */
  level: 2 | 3;
  /** 표시 텍스트(태그 제거·엔티티 디코드). */
  text: string;
  /** H2 는 "01","02"… (zero-pad), H3 는 "·". */
  num: string;
}

// 최상위 H2/H3 만 매칭(TipTap 산출은 헤딩이 중첩되지 않음). 여는 태그 속성·내부 HTML 캡처.
const HEADING_RE = /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi;

/** 내부 HTML 에서 태그 제거 → 순수 텍스트. */
function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

/** 라벨·slug 용 최소 엔티티 디코드(본문에 자주 나오는 것만). */
function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&nbsp;/g, " ");
}

/** 헤딩 내부 HTML → 표시 텍스트. */
function headingText(innerHtml: string): string {
  return decodeEntities(stripTags(innerHtml)).replace(/\s+/g, " ").trim();
}

/**
 * 텍스트 → slug(reference app.js 와 동일): 소문자 → 한글·영숫자·공백·하이픈만 → 공백을 '-' →
 * 40자 컷. 앞에 `sec-{i+1}` 을 붙여 중복 텍스트여도 id 가 유일하게 한다(i = 비어있지 않은 헤딩의 0-베이스 순번).
 */
function slugify(text: string, i: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^\w가-힣\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 40);
  return `sec-${i + 1}${base ? `-${base}` : ""}`;
}

/** 여는 태그 속성 문자열에서 기존 id 값 추출(붙여넣기 등으로 이미 있을 수 있음). 없으면 null. */
function existingId(attrs: string): string | null {
  const m = attrs.match(/\bid\s*=\s*["']([^"']*)["']/i);
  return m ? m[1] : null;
}

/**
 * 본문 HTML → { 헤딩 id 가 주입된 HTML, 목차 항목 }.
 * 텍스트가 빈 헤딩은 목차·순번에서 제외(reference 와 동일). 헤딩이 없으면 원본 HTML 을 그대로 돌려준다.
 * 목차 노출 여부(2개 미만 숨김)는 호출부에서 items.length 로 판단한다.
 */
export function buildToc(html: string): { html: string; items: TocItem[] } {
  if (!html) return { html: html ?? "", items: [] };

  const items: TocItem[] = [];
  let i = 0; // 비어있지 않은 헤딩 순번(id·slug 용)
  let h2n = 0; // H2 번호 카운터

  const out = html.replace(HEADING_RE, (full, lvlStr: string, attrs: string, inner: string) => {
    const text = headingText(inner);
    if (!text) return full; // 빈 헤딩은 건너뜀(순번 소비 안 함)

    const level: 2 | 3 = lvlStr === "3" ? 3 : 2;
    const keepId = existingId(attrs);
    const id = keepId ?? slugify(text, i);

    let num: string;
    if (level === 2) {
      h2n += 1;
      num = String(h2n).padStart(2, "0");
    } else {
      num = "·";
    }

    items.push({ id, level, text, num });
    i += 1;

    // 이미 id 가 있으면 그대로, 없으면 여는 태그에 주입(다른 속성은 보존).
    if (keepId) return full;
    return `<h${lvlStr} id="${id}"${attrs}>${inner}</h${lvlStr}>`;
  });

  return { html: out, items };
}
