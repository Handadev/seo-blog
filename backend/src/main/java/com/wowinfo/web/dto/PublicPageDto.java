package com.wowinfo.web.dto;

/**
 * 공개 페이지 응답 (M20.3) — GET /api/pages/{slug}. published=true 만 노출.
 * 고정 계약: {@code {slug, title, body}}.
 */
public record PublicPageDto(String slug, String title, String body) {
}
