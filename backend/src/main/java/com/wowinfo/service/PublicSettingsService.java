package com.wowinfo.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.web.dto.PublicSettingsDto;
import com.wowinfo.web.dto.admin.settings.AnalyticsConfig;
import com.wowinfo.web.dto.admin.settings.BrandingConfig;
import com.wowinfo.web.dto.admin.settings.BusinessInfo;
import com.wowinfo.web.dto.admin.settings.CacheConfig;
import com.wowinfo.web.dto.admin.settings.SiteVerificationEntry;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 공개 사이트 설정 조회 서비스 (api-spec §5.6 공개 대응, data-model §4.8 X-24) — 무인증·읽기 전용.
 * <p>
 * 관리자 설정 서비스(SUPER_ADMIN 권위·쓰기·무효화 책임)와 분리해, 여기서는 {@code site_setting} 의
 * 공개 노출 키만 읽어 {@link PublicSettingsDto} 로 합성한다. 노출 키는 공개 페이지 {@code <head>}/{@code <body>}
 * 에 어차피 주입되는 값들 뿐이다(메타·애널리틱스·스크립트·AdSense·ads.txt). 없는 키는 빈/ null.
 */
@Service
public class PublicSettingsService {

    static final String KEY_SITE_VERIFICATION = "site_verification";
    static final String KEY_ANALYTICS = "analytics";
    static final String KEY_HEAD_SCRIPTS = "head_scripts";
    static final String KEY_BODY_SCRIPTS = "body_scripts";
    static final String KEY_ADSENSE = "adsense_code";
    static final String KEY_ADS_TXT = "ads_txt";
    static final String KEY_ROBOTS_TXT = "robots_txt";
    static final String KEY_BRANDING = "branding";
    static final String KEY_BUSINESS_INFO = "business_info";
    static final String KEY_CACHE_CONFIG = "cache_config";

    /** 공개 노출 키 집합 — admin 전용 home_layout·theme_config 는 전용 공개 엔드포인트가 담당. */
    private static final Set<String> PUBLIC_KEYS = Set.of(
            KEY_SITE_VERIFICATION, KEY_ANALYTICS, KEY_HEAD_SCRIPTS, KEY_BODY_SCRIPTS, KEY_ADSENSE, KEY_ADS_TXT,
            KEY_ROBOTS_TXT, KEY_BRANDING, KEY_BUSINESS_INFO, KEY_CACHE_CONFIG);

    private final SiteSettingRepository siteSettingRepository;
    private final ObjectMapper objectMapper;

    public PublicSettingsService(SiteSettingRepository siteSettingRepository, ObjectMapper r2dbcObjectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.objectMapper = r2dbcObjectMapper;
    }

    /** 공개 설정 조립 — 공개 키 행들을 읽어 {@link PublicSettingsDto} 로 합성. 없는 키는 빈/ null. */
    public Mono<PublicSettingsDto> getPublicSettings() {
        return siteSettingRepository.findAllById(PUBLIC_KEYS)
                .collectMap(SiteSetting::getKey)
                .map(this::assemble);
    }

    private PublicSettingsDto assemble(Map<String, SiteSetting> rows) {
        List<SiteVerificationEntry> verification = readValue(rows.get(KEY_SITE_VERIFICATION),
                new TypeReference<List<SiteVerificationEntry>>() {});
        AnalyticsConfig analytics = readValue(rows.get(KEY_ANALYTICS), new TypeReference<AnalyticsConfig>() {});
        List<String> headScripts = readValue(rows.get(KEY_HEAD_SCRIPTS), new TypeReference<List<String>>() {});
        List<String> bodyScripts = readValue(rows.get(KEY_BODY_SCRIPTS), new TypeReference<List<String>>() {});
        String adsense = readValue(rows.get(KEY_ADSENSE), new TypeReference<String>() {});
        String adsTxt = readValue(rows.get(KEY_ADS_TXT), new TypeReference<String>() {});
        String robotsTxt = readValue(rows.get(KEY_ROBOTS_TXT), new TypeReference<String>() {});
        BrandingConfig branding = readValue(rows.get(KEY_BRANDING), new TypeReference<BrandingConfig>() {});
        if (branding != null) {
            // reviewNav 키 누락(legacy 저장본) 시 코드 기본값(노출 true·"리뷰")으로 정규화(M22).
            branding = branding.withReviewNavDefaults();
        }
        BusinessInfo businessInfo = readValue(rows.get(KEY_BUSINESS_INFO), new TypeReference<BusinessInfo>() {});
        CacheConfig cacheConfig = readValue(rows.get(KEY_CACHE_CONFIG), new TypeReference<CacheConfig>() {});
        return new PublicSettingsDto(
                verification == null ? List.of() : verification,
                analytics,
                headScripts == null ? List.of() : headScripts,
                bodyScripts == null ? List.of() : bodyScripts,
                adsense,
                adsTxt,
                robotsTxt,
                branding,
                businessInfo,
                cacheConfig == null ? CacheConfig.DEFAULT : cacheConfig.withDefaults());
    }

    private <T> T readValue(SiteSetting setting, TypeReference<T> ref) {
        if (setting == null || setting.getValue() == null) {
            return null;
        }
        try {
            return objectMapper.readValue(setting.getValue().asArray(), ref);
        } catch (IOException e) {
            throw new UncheckedIOException("site_setting JSONB 역직렬화 실패: " + setting.getKey(), e);
        }
    }
}
