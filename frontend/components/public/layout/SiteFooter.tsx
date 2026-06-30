/*
 * 사이트 푸터 (screen-spec §3.2, 레퍼런스 index.html site-footer).
 *
 * 브랜드+소개+SNS / 링크 컬럼 / 하단 바(법적 링크·저작권·사업자정보).
 * 사업자 정보는 lib/site-constants 하드코딩(X-30, placeholder — 실값 T4.9).
 *
 * M20.3(#1) 하이브리드 CMS:
 *  - 링크 컬럼은 백엔드 DB 푸터 그룹(footerGroups = GET /api/footer)을 우선 소비한다.
 *  - DB 그룹이 비었거나 fetch 실패(null)면 **기존 하드코딩 컬럼**(콘텐츠/회사/이용안내)으로 폴백.
 *  - 법적 링크(하단 바 FOOTER_BOTTOM_LINKS=이용약관/개인정보/문의)는 코드 유지(DB와 공존).
 */
import Link from "next/link";
import { getCategories } from "@/lib/api";
import type {
  CategoryDto,
  PublicBranding,
  PublicBusinessInfo,
  PublicFooterGroup,
} from "@/lib/types";
import { DEFAULT_BRANDING } from "@/lib/site";
import { Brand } from "./Brand";
import { SOCIAL_ICONS } from "@/components/public/icons";
import {
  SITE_TAGLINE,
  SOCIAL_ORDER,
  FOOTER_COMPANY_LINKS,
  FOOTER_LEGAL_LINKS,
  FOOTER_BOTTOM_LINKS,
  copyrightOf,
  formatBusinessInfo,
} from "@/lib/site-constants";

/**
 * href 분류 — 외부(http(s):// · //-시작), 내부(/ 시작 루트상대), 그 외(unsafe).
 * unsafe(예: javascript:·data:·상대경로)는 클릭 링크로 렌더하지 않는다(저장 XSS 방어 — 백엔드
 * externalHref 는 스킴 검증을 하지 않으므로 공개 렌더 경계에서 한 번 더 차단한다).
 */
function classifyHref(href: string): "external" | "internal" | "unsafe" {
  if (/^https?:\/\//i.test(href) || href.startsWith("//")) return "external";
  // 루트상대만 내부로 허용(/p/{slug}·/category/...). 단일 "/" 도 허용.
  if (/^\/(?!\/)/.test(href)) return "internal";
  return "unsafe";
}

/** 단일 링크 — 내부면 next/link, 외부면 새 탭 <a>(rel noopener), unsafe 면 비링크 텍스트. */
function FooterLink({ href, label }: { href: string; label: string }) {
  const kind = classifyHref(href);
  if (kind === "external") {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    );
  }
  if (kind === "internal") {
    return <Link href={href}>{label}</Link>;
  }
  // unsafe — 클릭 불가 텍스트로 강등(javascript:/data: 등 위장 스킴 차단).
  return <span>{label}</span>;
}

export async function SiteFooter({
  branding,
  businessInfo,
  footerGroups,
}: {
  branding?: PublicBranding | null;
  businessInfo?: PublicBusinessInfo | null;
  /** DB 푸터 그룹(M20.3). null·빈 배열이면 하드코딩 컬럼으로 폴백. */
  footerGroups?: PublicFooterGroup[] | null;
}) {
  // DB 그룹 유효성 — 그룹이 하나라도 있고 링크가 채워졌으면 DB 모드.
  const dbGroups = (footerGroups ?? []).filter((g) => g.links.length > 0);
  const useDbGroups = dbGroups.length > 0;

  // 하드코딩 폴백 모드일 때만 카테고리(콘텐츠 컬럼)를 fetch한다.
  let categories: CategoryDto[] = [];
  if (!useDbGroups) {
    try {
      const res = await getCategories();
      categories = res.content;
    } catch {
      // 실패 시 콘텐츠 컬럼은 리뷰 링크만.
    }
  }

  const b = branding ?? DEFAULT_BRANDING;
  const siteName = b.nameKo || DEFAULT_BRANDING.nameKo;
  const bizLine = formatBusinessInfo(businessInfo ?? null);

  // 푸터 소개문(M16/M25) — branding.description 우선, 미설정 시 정적 SITE_TAGLINE 폴백.
  const tagline = b.description?.trim() || SITE_TAGLINE;
  // 소셜 채널(M25) — branding.socialLinks 에서 채워진 채널만 노출(빈 채널 자동 숨김).
  // 외부 http(s) URL 만 링크로 렌더한다(저장 XSS 위장 스킴은 classifyHref 가 차단 → 비노출).
  const social = b.socialLinks;
  const socialItems = SOCIAL_ORDER.map((item) => {
    const href = social?.[item.key]?.trim() ?? "";
    return { ...item, href };
  }).filter((s) => s.href !== "" && classifyHref(s.href) === "external");

  return (
    <footer className="site-footer">
      <div className="wrap footer-top">
        <div className="footer-brand">
          <Brand branding={branding} />
          <p>{tagline}</p>
          {socialItems.length > 0 && (
            <div className="footer-social">
              {socialItems.map((s) => {
                const Icon = SOCIAL_ICONS[s.key];
                return (
                  <a
                    key={s.key}
                    className="icon-btn"
                    href={s.href}
                    aria-label={s.label}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon />
                  </a>
                );
              })}
            </div>
          )}
        </div>

        {useDbGroups ? (
          // DB 푸터 그룹 — 대분류 제목 + 링크(내부/외부 자동 분기).
          dbGroups.map((group, gi) => (
            <div className="footer-col" key={`${group.title}-${gi}`}>
              <h4>{group.title}</h4>
              <ul>
                {group.links.map((l, li) => (
                  <li key={`${l.href}-${li}`}>
                    <FooterLink href={l.href} label={l.label} />
                  </li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          // 하드코딩 폴백 — 콘텐츠(카테고리)·회사·이용안내 3컬럼.
          <>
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
          </>
        )}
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
