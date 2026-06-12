package com.wowinfo.domain.jsonb;

/**
 * site_setting[theme_config] — 테마 스튜디오 설정 (data-model §6.7).
 * 영속 키는 preset/accent/tone/radius/font/mode 뿐이다.
 * catColors 는 영속하지 않는다 — category.color 가 단일 소스(X-2 확정 A).
 *
 * @param preset 프리셋 6종(classic-amber 등)
 * @param accent 강조색 oklch 문자열
 * @param tone   warm | neutral | cool
 * @param radius 0 | 8 | 14 | 20 (px)
 * @param font   pretendard | system | serif
 * @param mode   light | dark (미리보기용)
 */
public record ThemeConfig(
        String preset,
        String accent,
        String tone,
        Integer radius,
        String font,
        String mode) {}
