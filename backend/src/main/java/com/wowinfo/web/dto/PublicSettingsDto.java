package com.wowinfo.web.dto;

import com.wowinfo.web.dto.admin.settings.AnalyticsConfig;
import com.wowinfo.web.dto.admin.settings.BrandingConfig;
import com.wowinfo.web.dto.admin.settings.BusinessInfo;
import com.wowinfo.web.dto.admin.settings.CacheConfig;
import com.wowinfo.web.dto.admin.settings.SiteVerificationEntry;

import java.util.List;

/**
 * 공개 사이트 설정 (api-spec §5.6 공개 대응, data-model §4.8 X-24) — 무인증 GET {@code /api/settings}.
 * <p>
 * 관리자 설정({@code SiteSettingsDto}) 중 <b>공개 페이지 {@code <head>}/{@code <body>} 에 어차피 주입되는
 * 값만</b> 노출한다 — 소유확인 메타·애널리틱스(GA4/Clarity/excludeAdmin)·head/body 스크립트·AdSense·
 * {@code ads.txt}. 모두 브라우저로 전달되는 값이라 비밀이 아니다. 관리 전용 메타데이터(updatedBy 등)는 제외한다.
 *
 * @param siteVerification 소유확인 메타 배열(순서대로 {@code <head>} 삽입)
 * @param analytics        GA4/Clarity/excludeAdmin
 * @param headScripts      {@code <head>} 주입 스니펫 목록
 * @param bodyScripts      {@code <body>} 주입 스니펫 목록
 * @param adsenseCode      AdSense 코드(head 주입)
 * @param adsTxt           {@code /ads.txt} 본문
 * @param robotsTxt        {@code /robots.txt} 본문(raw) — 공개 robots.txt route 가 소비, 비면 기본 규칙 폴백
 * @param branding         브랜딩(사이트명·로고·파비콘 — M9.1, 공개 헤더·{@code <head>} 주입)
 * @param businessInfo     사업자 정보(푸터·법적 페이지 — M9.2)
 * @param cacheConfig      캐시 TTL(콘텐츠·인기순위) — 프론트 랭킹 섬이 갱신 주기로 사용
 */
public record PublicSettingsDto(
        List<SiteVerificationEntry> siteVerification,
        AnalyticsConfig analytics,
        List<String> headScripts,
        List<String> bodyScripts,
        String adsenseCode,
        String adsTxt,
        String robotsTxt,
        BrandingConfig branding,
        BusinessInfo businessInfo,
        CacheConfig cacheConfig) {
}
