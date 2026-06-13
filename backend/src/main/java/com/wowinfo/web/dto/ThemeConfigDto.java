package com.wowinfo.web.dto;

import java.util.Map;

/**
 * 사이트 테마 응답 (api-spec §2.7) — 공개 렌더용 토큰.
 * <p>
 * {@code catColors} 는 {@code theme_config} 에 영속하지 않는다 — {@code category.color} 가 단일
 * 소스(X-2/D-4). 서비스(T2.8)가 GET 시 카테고리에서 {@code {slug: color}} 로 조립한다.
 *
 * @param radius 0 | 8 | 14 | 20 (px)
 * @param catColors {slug → oklch}, category.color 에서 파생
 */
public record ThemeConfigDto(
        String preset,
        String accent,
        String tone,
        Integer radius,
        String font,
        String mode,
        Map<String, String> catColors) {
}
