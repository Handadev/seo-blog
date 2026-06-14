/*
 * 사이트 푸터 (screen-spec §3.2, 레퍼런스 index.html site-footer).
 *
 * 브랜드+소개+SNS / 링크 컬럼(콘텐츠·회사·이용안내) / 하단 바(법적 링크·저작권·사업자정보).
 * "콘텐츠" 컬럼 = 카테고리(API 동적) + '리뷰' 고정 항목(X-32).
 * 사업자 정보는 lib/site-constants 하드코딩(X-30, placeholder — 실값 T4.9).
 */
import Link from "next/link";
import { getCategories } from "@/lib/api";
import type {
  CategoryDto,
  PublicBranding,
  PublicBusinessInfo,
} from "@/lib/types";
import { DEFAULT_BRANDING } from "@/lib/site";
import { Brand } from "./Brand";
import { SOCIAL_ICONS } from "@/components/public/icons";
import {
  SITE_TAGLINE,
  SOCIAL_LINKS,
  FOOTER_COMPANY_LINKS,
  FOOTER_LEGAL_LINKS,
  FOOTER_BOTTOM_LINKS,
  copyrightOf,
  formatBusinessInfo,
} from "@/lib/site-constants";

export async function SiteFooter({
  branding,
  businessInfo,
}: {
  branding?: PublicBranding | null;
  businessInfo?: PublicBusinessInfo | null;
}) {
  let categories: CategoryDto[] = [];
  try {
    const res = await getCategories();
    categories = res.content;
  } catch {
    // 실패 시 콘텐츠 컬럼은 리뷰 링크만.
  }

  const siteName = (branding ?? DEFAULT_BRANDING).nameKo || DEFAULT_BRANDING.nameKo;
  const bizLine = formatBusinessInfo(businessInfo ?? null);

  return (
    <footer className="site-footer">
      <div className="wrap footer-top">
        <div className="footer-brand">
          <Brand branding={branding} />
          <p>{SITE_TAGLINE}</p>
          <div className="footer-social">
            {SOCIAL_LINKS.map((s) => {
              const Icon = SOCIAL_ICONS[s.icon];
              return (
                <a key={s.label} className="icon-btn" href={s.href} aria-label={s.label}>
                  <Icon />
                </a>
              );
            })}
          </div>
        </div>

        <div className="footer-col">
          <h4>콘텐츠</h4>
          <ul>
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/category/${c.slug}`}>{c.name}</Link>
              </li>
            ))}
            <li>
              <Link href="/reviews">리뷰</Link>
            </li>
          </ul>
        </div>

        <div className="footer-col">
          <h4>회사</h4>
          <ul>
            {FOOTER_COMPANY_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="footer-col">
          <h4>이용 안내</h4>
          <ul>
            {FOOTER_LEGAL_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  style={
                    l.emphasis
                      ? { fontWeight: 700, color: "var(--text)" }
                      : undefined
                  }
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="wrap">
        <div className="footer-bottom">
          <div className="legal">
            {FOOTER_BOTTOM_LINKS.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
          </div>
          <span style={{ marginLeft: "auto" }}>{copyrightOf(siteName)}</span>
          {bizLine && <div className="footer-biz">{bizLine}</div>}
        </div>
      </div>
    </footer>
  );
}
