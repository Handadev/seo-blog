package com.wowinfo.web.dto.admin.settings;

import java.util.List;

/**
 * 사이트 설정 GET/PUT 본문 (api-spec §5.6, data-model §4.8 X-24).
 * <p>
 * {@code home_layout}·{@code theme_config} 는 전용 엔드포인트(§5.7·§5.8)가 담당하고, 여기서는
 * 메타·스크립트·광고 키만 다룬다(고정 화이트리스트). PUT 은 부분 갱신을 허용한다 — null 필드는
 * 해당 {@code site_setting} 키를 건드리지 않고, 비어있지 않게 전달된 키만 갱신한다.
 *
 * @param siteVerification 소유확인 메타 배열({@code metaTag} 는 단일 {@code <meta>} 만 — security §6.1)
 * @param analytics        GA4/Clarity/excludeAdmin
 * @param headScripts      head 주입 스니펫 목록
 * @param bodyScripts      body 주입 스니펫 목록
 * @param adsenseCode      AdSense 코드(head 주입, X-11 CSP 연계)
 * @param adsTxt           {@code /ads.txt} 본문
 * @param robotsTxt        {@code /robots.txt} 본문(raw) — 비우면 프론트가 기본 규칙으로 폴백
 * @param branding         브랜딩(사이트명·로고·파비콘 — M9.1, 화이트라벨)
 * @param businessInfo     사업자 정보(푸터·법적 페이지 — M9.2)
 * @param mediaDefaultFormat 업로드 이미지 기본 저장 포맷(M11.2) — {@code webp|avif}(기본 {@code webp}).
 *                           업로드 시 {@code format=auto} 가 이 값으로 해석된다. 관리자 전용 키
 *                           ({@code media.default_format}, 공개 노출 안 함)이며 {@code auto/original} 은 불가.
 * @param cacheConfig      캐시 TTL(콘텐츠 장기·인기순위 단기) — 엣지 Cache-Control·랭킹 섬 주기 제어
 */
public record SiteSettingsDto(
        List<SiteVerificationEntry> siteVerification,
        AnalyticsConfig analytics,
        List<String> headScripts,
        List<String> bodyScripts,
        String adsenseCode,
        String adsTxt,
        String robotsTxt,
        BrandingConfig branding,
        BusinessInfo businessInfo,
        String mediaDefaultFormat,
        CacheConfig cacheConfig) {
}
