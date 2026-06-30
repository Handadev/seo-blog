package com.wowinfo.web.dto.admin.settings;

/**
 * 푸터 소셜 채널 링크 (M25) — {@code branding.socialLinks} 중첩 객체.
 * <p>
 * 운영자가 코드 배포 없이 푸터 SNS 아이콘의 실제 URL 을 설정한다. 각 필드는 채널 프로필 URL(절대 {@code http(s)://})
 * 이며, 미설정(null·공백)이면 푸터에서 해당 아이콘을 숨긴다(placeholder 링크 노출 안 함). branding 이 JSONB key-value 라
 * 마이그레이션 없이 키를 추가하며, 기존 저장본에 키가 없으면(역직렬화 시 {@code null}) 전부 미설정으로 간주한다.
 * <p>
 * 검증({@link com.wowinfo.service.admin.SettingsAdminService})은 각 URL 을 trim·공백→null 정규화하고, non-null 이면
 * {@code http://}·{@code https://} 스킴만 허용한다(≤300자). 저장 XSS 방어를 위해 javascript:·data: 등 위장 스킴을 거부한다
 * (공개 푸터 렌더 경계에서도 한 번 더 차단하는 이중 방어).
 *
 * @param x            X(트위터) 프로필 URL
 * @param youtube      YouTube 채널 URL
 * @param instagram    Instagram 프로필 URL
 * @param facebook     Facebook 페이지 URL
 * @param threads      Threads 프로필 URL
 * @param tiktok       TikTok 프로필 URL
 * @param naverBlog    네이버 블로그 URL
 * @param kakaoChannel 카카오톡 채널 URL
 */
public record SocialLinks(
        String x,
        String youtube,
        String instagram,
        String facebook,
        String threads,
        String tiktok,
        String naverBlog,
        String kakaoChannel) {
}
