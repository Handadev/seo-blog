/*
 * 브랜드 마크 (.brand — 헤더/푸터 공용).
 * "W" 마크 + "와우<b>인포</b>" → / 이동.
 */
import Link from "next/link";
import { SITE_BRAND } from "@/lib/site-constants";

export function Brand() {
  return (
    <Link className="brand" href="/">
      <span className="mark">{SITE_BRAND.mark}</span>
      <span className="name">
        {SITE_BRAND.namePrefix}
        <b>{SITE_BRAND.nameSuffix}</b>
      </span>
    </Link>
  );
}
