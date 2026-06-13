package com.wowinfo.web.dto.admin.settings;

/**
 * 소유확인 메타 항목 (api-spec §5.6, data-model §4.8 X-24) — 배열형 {@code site_verification} 요소.
 * <p>
 * {@code metaTag} 는 <b>단일 {@code <meta>} 태그만</b> 허용한다(파싱 검증, security-spec §6.1).
 * 검증은 서비스가 {@code HtmlSanitizer.validateMetaTag} 로 수행한다(script/기타 거부).
 *
 * @param provider 임의 제공자명(google/naver/bing/기타)
 * @param metaTag  단일 {@code <meta>} 태그 문자열
 */
public record SiteVerificationEntry(String provider, String metaTag) {
}
