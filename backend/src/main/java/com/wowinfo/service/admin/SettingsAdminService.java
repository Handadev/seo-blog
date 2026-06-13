package com.wowinfo.service.admin;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.service.sanitize.HtmlSanitizer;
import com.wowinfo.web.dto.admin.settings.AnalyticsConfig;
import com.wowinfo.web.dto.admin.settings.SiteSettingsDto;
import com.wowinfo.web.dto.admin.settings.SiteVerificationEntry;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import io.r2dbc.postgresql.codec.Json;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 사이트 설정 관리 서비스 (api-spec §5.6, data-model §4.8 X-24) — SUPER_ADMIN 전용.
 * <p>
 * 메타·스크립트·광고 키만 다룬다({@code home_layout}·{@code theme_config} 는 전용 서비스). 키는 <b>고정
 * 화이트리스트</b>로 검증한다 — 미허용 키가 PUT 본문에 직렬화되는 일은 없으나(레코드 필드 고정), 각 키별
 * <b>값 타입·{@code site_verification[].metaTag} 단일 {@code <meta>} 검증</b>을 강제한다(미충족 시 422).
 * <p>
 * 저장은 키별 1행으로 {@code site_setting} 에 upsert 한다(다형 JSONB value). PUT 은 부분 갱신 — null 필드는
 * 해당 키를 건드리지 않는다. 변경이 1건이라도 있으면 {@link CacheInvalidationService#invalidateAll}
 * ("settings-saved")로 전 페이지를 무효화한다(메타/스크립트는 전 페이지 {@code <head>} 영향).
 */
@Service
public class SettingsAdminService {

    static final String KEY_SITE_VERIFICATION = "site_verification";
    static final String KEY_ANALYTICS = "analytics";
    static final String KEY_HEAD_SCRIPTS = "head_scripts";
    static final String KEY_BODY_SCRIPTS = "body_scripts";
    static final String KEY_ADSENSE = "adsense_code";
    static final String KEY_ADS_TXT = "ads_txt";

    /** 이 서비스가 관할하는 고정 키 집합(home_layout·theme_config 제외). */
    private static final Set<String> MANAGED_KEYS = Set.of(
            KEY_SITE_VERIFICATION, KEY_ANALYTICS, KEY_HEAD_SCRIPTS, KEY_BODY_SCRIPTS, KEY_ADSENSE, KEY_ADS_TXT);

    private final SiteSettingRepository siteSettingRepository;
    private final HtmlSanitizer htmlSanitizer;
    private final CacheInvalidationService cacheInvalidation;
    private final CurrentAdmin currentAdmin;
    private final TransactionalOperator tx;
    private final ObjectMapper objectMapper;

    public SettingsAdminService(SiteSettingRepository siteSettingRepository,
                                HtmlSanitizer htmlSanitizer,
                                CacheInvalidationService cacheInvalidation,
                                CurrentAdmin currentAdmin,
                                TransactionalOperator tx,
                                ObjectMapper r2dbcObjectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.htmlSanitizer = htmlSanitizer;
        this.cacheInvalidation = cacheInvalidation;
        this.currentAdmin = currentAdmin;
        this.tx = tx;
        this.objectMapper = r2dbcObjectMapper;
    }

    // ─────────────────────────────── 조회 (§5.6 GET) ───────────────────────────────

    /** 전체 설정 조립 (§5.6) — 관할 키 행들을 읽어 {@link SiteSettingsDto} 로 합성. 없는 키는 빈/ null. */
    public Mono<SiteSettingsDto> getSettings() {
        return siteSettingRepository.findAllById(MANAGED_KEYS)
                .collectMap(SiteSetting::getKey)
                .map(this::assemble);
    }

    private SiteSettingsDto assemble(Map<String, SiteSetting> rows) {
        List<SiteVerificationEntry> verification = readValue(rows.get(KEY_SITE_VERIFICATION),
                new TypeReference<List<SiteVerificationEntry>>() {});
        AnalyticsConfig analytics = readValue(rows.get(KEY_ANALYTICS), new TypeReference<AnalyticsConfig>() {});
        List<String> headScripts = readValue(rows.get(KEY_HEAD_SCRIPTS), new TypeReference<List<String>>() {});
        List<String> bodyScripts = readValue(rows.get(KEY_BODY_SCRIPTS), new TypeReference<List<String>>() {});
        String adsense = readValue(rows.get(KEY_ADSENSE), new TypeReference<String>() {});
        String adsTxt = readValue(rows.get(KEY_ADS_TXT), new TypeReference<String>() {});
        return new SiteSettingsDto(
                verification == null ? List.of() : verification,
                analytics,
                headScripts == null ? List.of() : headScripts,
                bodyScripts == null ? List.of() : bodyScripts,
                adsense,
                adsTxt);
    }

    // ─────────────────────────────── 갱신 (§5.6 PUT) ───────────────────────────────

    /**
     * 부분 갱신 (§5.6) — null 이 아닌 필드만 해당 키를 upsert 한다. {@code site_verification[].metaTag} 는
     * 단일 {@code <meta>} 검증을 통과해야 하며(미통과 422), 통과한 정규화 태그로 다시 저장한다. 변경이 1건이라도
     * 있으면 전체 무효화. 변경 사항 반영 후 갱신된 전체 설정을 반환한다.
     */
    public Mono<SiteSettingsDto> updateSettings(SiteSettingsDto req) {
        List<SiteSetting> toSave = new ArrayList<>();

        if (req.siteVerification() != null) {
            List<SiteVerificationEntry> validated = validateVerification(req.siteVerification());
            toSave.add(row(KEY_SITE_VERIFICATION, validated));
        }
        if (req.analytics() != null) {
            toSave.add(row(KEY_ANALYTICS, req.analytics()));
        }
        if (req.headScripts() != null) {
            toSave.add(row(KEY_HEAD_SCRIPTS, req.headScripts()));
        }
        if (req.bodyScripts() != null) {
            toSave.add(row(KEY_BODY_SCRIPTS, req.bodyScripts()));
        }
        if (req.adsenseCode() != null) {
            toSave.add(row(KEY_ADSENSE, req.adsenseCode()));
        }
        if (req.adsTxt() != null) {
            toSave.add(row(KEY_ADS_TXT, req.adsTxt()));
        }

        if (toSave.isEmpty()) {
            // 변경 없음 — 무효화·저장 없이 현재 상태만 반환.
            return getSettings();
        }

        return currentAdmin.requireId().flatMap(adminId -> {
            Set<String> keys = toSave.stream().map(SiteSetting::getKey)
                    .collect(java.util.stream.Collectors.toUnmodifiableSet());
            // 기존 행 여부로 INSERT/UPDATE 를 가른다(Persistable — asNew()=INSERT).
            Mono<Void> persist = siteSettingRepository.findAllById(keys)
                    .map(SiteSetting::getKey)
                    .collectList()
                    .flatMapMany(existing -> Flux.fromIterable(toSave).flatMap(s -> {
                        s.setUpdatedAt(OffsetDateTime.now());
                        s.setUpdatedBy(adminId);
                        if (!existing.contains(s.getKey())) {
                            s.asNew();
                        }
                        return siteSettingRepository.save(s);
                    }))
                    .then();
            return persist.as(tx::transactional)
                    .then(cacheInvalidation.invalidateAll("settings-saved"))
                    .then(getSettings());
        });
    }

    // ─────────────────────────────── 검증 ───────────────────────────────

    /**
     * {@code site_verification[].metaTag} 단일 {@code <meta>} 검증 (X-24, security §6.1).
     * 통과한 정규화 태그로 엔트리를 재구성한다. 하나라도 부적합이면 422.
     */
    private List<SiteVerificationEntry> validateVerification(List<SiteVerificationEntry> entries) {
        List<SiteVerificationEntry> out = new ArrayList<>(entries.size());
        for (int i = 0; i < entries.size(); i++) {
            SiteVerificationEntry e = entries.get(i);
            Optional<String> normalized = htmlSanitizer.validateMetaTag(e == null ? null : e.metaTag());
            if (normalized.isEmpty()) {
                throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                        Map.of("siteVerification[" + i + "].metaTag", "단일 <meta> 태그만 허용됩니다."));
            }
            out.add(new SiteVerificationEntry(e.provider(), normalized.get()));
        }
        return out;
    }

    // ─────────────────────────────── 직렬화 헬퍼 ───────────────────────────────

    private SiteSetting row(String key, Object value) {
        return SiteSetting.builder().key(key).value(toJson(value, key)).build();
    }

    private Json toJson(Object value, String label) {
        try {
            return Json.of(objectMapper.writeValueAsBytes(value));
        } catch (IOException e) {
            throw new UncheckedIOException("site_setting JSONB 직렬화 실패: " + label, e);
        }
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
