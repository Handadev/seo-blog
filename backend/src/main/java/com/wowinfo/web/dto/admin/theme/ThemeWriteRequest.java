package com.wowinfo.web.dto.admin.theme;

import java.util.Map;

/**
 * 테마 저장 본문 (api-spec §5.8, data-model §6.7) — {@code ThemeConfig} 전체 + 작업용 {@code catColors}.
 * <p>
 * {@code preset/accent/tone/radius/font/mode} 만 {@code theme_config} 에 영속한다.
 * {@code catColors} 는 영속하지 않고 {@code category.color} 로 write-through 한다(X-2/D-4 — category 가 단일 소스).
 *
 * @param preset    프리셋 6종(classic-amber/midnight-blue/forest/rose-magazine/monochrome/sunset-coral)
 * @param accent    강조색 oklch 문자열
 * @param tone      warm | neutral | cool
 * @param radius    0 | 8 | 14 | 20 (px)
 * @param font      pretendard | system | serif
 * @param mode      light | dark
 * @param catColors {slug → oklch} — 영속 안 함, category.color write-through 용
 */
public record ThemeWriteRequest(
        String preset,
        String accent,
        String tone,
        Integer radius,
        String font,
        String mode,
        Map<String, String> catColors) {
}
