package com.wowinfo.web.dto;

/**
 * slug 리다이렉트 조회 응답 (api-spec §4.10) — {@code {oldSlug, slug}}.
 * <p>
 * {@code slug} 는 {@code post_redirect → post} 조인으로 해소한 현재 slug(체인 없이 항상 최신). 프론트가
 * 이 값으로 301 을 수행한다(X-6). T2.10(worker-2) 사용.
 */
public record RedirectResultDto(String oldSlug, String slug) {
}
