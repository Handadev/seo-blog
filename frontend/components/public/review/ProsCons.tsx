/*
 * 좋았던 점 / 아쉬운 점 (screen-spec §4.4 — pros-cons).
 *
 * 레퍼런스 .pc.pro / .pc.con = [h4(아이콘+제목) + ul]. pros[]·cons[] 가 둘 다 비면 생략,
 * 한쪽만 있으면 있는 쪽만 렌더(누락 = 블록 생략). ::before 의 +/– 마커는 globals.css.
 */

/** pros h4 의 체크 아이콘. */
function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

/** cons h4 의 마이너스 아이콘. */
function MinusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
      <path d="M5 12h14" />
    </svg>
  );
}

export function ProsCons({ pros, cons }: { pros: string[]; cons: string[] }) {
  if (pros.length === 0 && cons.length === 0) return null;
  return (
    <div className="pros-cons">
      {pros.length > 0 && (
        <div className="pc pro">
          <h4>
            <CheckIcon />
            <span>좋았던 점</span>
          </h4>
          <ul>
            {pros.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {cons.length > 0 && (
        <div className="pc con">
          <h4>
            <MinusIcon />
            <span>아쉬운 점</span>
          </h4>
          <ul>
            {cons.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
