/*
 * 공용 메타데이터 빌더 (M4 — T4.1, seo-rendering §3).
 *
 * App Router generateMetadata 가 반환할 Metadata 객체 조립을 한곳에 모은다.
 * 폴백 체인(§3 머리말·3.2):
 *   title       : meta_title → title
 *   description : meta_description → dek → SITE_DESCRIPTION
 *   og:image    : og_image → cover_image → OG_DEFAULT
 *   og:image:alt: cover_image_alt → title
 * robots 는 §3.1 — DRAFT 면 robots_index 무관 noindex 강제(호출측이 index 계산해 전달).
 * 메타 fetch 는 본문과 동일 lib/api 함수를 재사용해 캐시 태그를 공유한다(별도 fetch 금지).
 */
import type { Metadata } from "next";
import { OG_DEFAULT, SITE_LOCALE, SITE_URL } from "@/lib/site";

/** OG 이미지 규격(§3.2 고정). */
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

/** 글 상세(article)·목록(website) 공용 OG 이미지 1장 빌더. */
function ogImage(url: string, alt: string) {
  return [{ url, width: OG_WIDTH, height: OG_HEIGHT, alt }];
}

/**
 * 글 상세(ARTICLE·REVIEW) 메타 빌더 입력 — PostDetail 에서 추린 SEO 필드.
 * 캐시 공유를 위해 호출측이 getPost() 결과를 그대로 넘긴다.
 */
export interface PostMetaInput {
  slug: string;
  title: string;
  dek: string;
  metaTitle: string;
  metaDescription: string;
  ogImage: string;
  coverImage: string;
  coverImageAlt: string;
  canonicalUrl: string;
  /** PUBLISHED && robots_index 일 때만 true(호출측에서 DRAFT noindex 강제 반영). */
  index: boolean;
  publishedAt: string;
  updatedAt: string;
  /** og article:section */
  sectionName?: string;
  /** og article:tag */
  tagNames?: string[];
  /** 사이트명(og:site_name) — M9 동적 브랜드. 호출측이 getSiteName() 결과를 주입. */
  siteName: string;
}

/** 글 상세 generateMetadata 본체(§3.1·3.2·3.3). */
export function buildPostMetadata(p: PostMetaInput): Metadata {
  const title = p.metaTitle || p.title;
  const description = p.metaDescription || p.dek || undefined;
  const image = p.ogImage || p.coverImage || OG_DEFAULT;
  const imageAlt = p.coverImageAlt || title;
  const canonical = p.canonicalUrl || `${SITE_URL}/posts/${p.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: p.index, follow: true },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonical,
      siteName: p.siteName,
      locale: SITE_LOCALE,
      images: ogImage(image, imageAlt),
      publishedTime: p.publishedAt,
      modifiedTime: p.updatedAt,
      section: p.sectionName,
      tags: p.tagNames,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

/**
 * 목록·정적 라우트(website 타입) 메타 빌더 — 홈·카테고리·리뷰허브·태그(§3.1).
 * robots 기본 index,follow. noindex 라우트(태그)는 index:false 로 호출.
 */
export interface ListMetaInput {
  title: string;
  description?: string;
  /** 자기 정규 URL(절대). 쿼리 뷰는 기본 URL 로 지정해 색인 방지(§2 노트). */
  canonical: string;
  index?: boolean;
  follow?: boolean;
  /** 사이트명(og:site_name·OG 이미지 alt) — M9 동적 브랜드. 호출측이 getSiteName() 주입. */
  siteName: string;
}

export function buildListMetadata({
  title,
  description,
  canonical,
  index = true,
  follow = true,
  siteName,
}: ListMetaInput): Metadata {
  return {
    // 호출측이 사이트명을 포함한 완전한 title(예: "지원금 — 와우인포")을 제공한다. 루트 layout 의
    // title.template(`%s · 사이트명`)이 또 붙으면 사이트명이 중복(예: "지원금 — 와우인포 · 와우인포")되므로
    // absolute 로 감싸 template 을 우회한다(홈·검색과 동일 패턴). openGraph.title 은 template 영향이
    // 없으므로 아래에서 그대로 string title 을 쓴다.
    title: { absolute: title },
    description,
    alternates: { canonical },
    robots: { index, follow },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName,
      locale: SITE_LOCALE,
      images: ogImage(OG_DEFAULT, siteName),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [OG_DEFAULT],
    },
  };
}
