/*
 * robots.txt — Next App Router 파일 규약(MetadataRoute.Robots). seo-rendering §5.2·T4.4·D-3.
 *
 * Disallow: /admin(관리자 크롤링 차단 — 페이지 noindex 와 이중 방어)·/api/(백엔드 프록시)·
 * /search(thin content). sitemap 위치 명시 + host.
 */

import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/search"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
