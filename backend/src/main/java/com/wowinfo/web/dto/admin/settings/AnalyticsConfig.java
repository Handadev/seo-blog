package com.wowinfo.web.dto.admin.settings;

/**
 * 애널리틱스 설정 (api-spec §5.6, data-model §4.8) — {@code analytics} 키.
 *
 * @param ga4          GA4 측정 ID(예: {@code G-XXXX})
 * @param clarity      Microsoft Clarity 프로젝트 ID
 * @param excludeAdmin 관리자 세션 쿠키 보유 시 추적 스크립트 미주입(X-24)
 */
public record AnalyticsConfig(String ga4, String clarity, Boolean excludeAdmin) {
}
