/*
 * Newsletter 블록 (screen-spec §4.1 — 기본 비활성/14장).
 *
 * 보통 enabled=false 라 렌더 단계 전에 걸러지지만, 켜진 경우를 위해 표시만 제공한다.
 * 실제 구독 폼 동작(POST)은 14장(뉴스레터) 도입 시 — 여기선 시각만(입력은 비활성).
 */
import { Box } from "@/components/public/sidebar/Box";
import type { NewsletterOpts } from "./opts";

export function NewsletterBlock({ opts }: { opts: NewsletterOpts }) {
  return (
    <section>
      <Box title={opts.title} variant="newsletter">
        {opts.desc && <p>{opts.desc}</p>}
        <div className="row">
          <input type="email" placeholder="이메일 주소" aria-label="이메일 주소" disabled />
          <button className="btn" type="button" disabled>
            구독
          </button>
        </div>
      </Box>
    </section>
  );
}
