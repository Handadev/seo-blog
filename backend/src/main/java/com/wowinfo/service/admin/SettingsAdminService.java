package com.wowinfo.service.admin;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.service.sanitize.HtmlSanitizer;
import com.wowinfo.web.dto.admin.settings.AnalyticsConfig;
import com.wowinfo.web.dto.admin.settings.BrandingConfig;
import com.wowinfo.web.dto.admin.settings.BusinessInfo;
import com.wowinfo.web.dto.admin.settings.CacheConfig;
import com.wowinfo.web.dto.admin.settings.SiteSettingsDto;
import com.wowinfo.web.dto.admin.settings.SiteVerificationEntry;
import com.wowinfo.web.dto.admin.settings.SocialLinks;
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
    static final String KEY_ROBOTS_TXT = "robots_txt";
    static final String KEY_BRANDING = "branding";
    static final String KEY_BUSINESS_INFO = "business_info";
    static final String KEY_MEDIA_FORMAT = "media.default_format";
    static final String KEY_CACHE_CONFIG = "cache_config";

    /** 캐시 TTL 허용 범위(초) — 콘텐츠 1분~7일, 인기순위 10초~1시간. 범위 밖 422. */
    static final int CACHE_POST_MIN = 60, CACHE_POST_MAX = 604800;
    static final int CACHE_RANKING_MIN = 10, CACHE_RANKING_MAX = 3600;

    /** robots.txt 본문 최대 길이(자) — 정상 robots.txt 는 수백 바이트. 비정상 거대 입력 차단(422). */
    static final int ROBOTS_TXT_MAX = 10000;

    static final Set<String> LOGO_MODES = Set.of("monogram", "image");
    /** 업로드 기본 저장 포맷 허용값(M11.2) — auto/original 은 사이트 기본값으로 부적절. */
    static final Set<String> MEDIA_FORMATS = Set.of("webp", "avif");
    /** {@code media.default_format} 부재 시 코드 기본값(V2 시드 checksum 불변이라 행 추가 대신 코드 fallback). */
    static final String DEFAULT_MEDIA_FORMAT = "webp";

    /**
     * 애널리틱스 ID 형식 화이트리스트 (M2) — 이 값들은 inline {@code <script>} 본문에 박히므로
     * 자유 문자열을 허용하면 {@code </script>} 조기 종료로 스크립트 컨텍스트를 탈출할 수 있다.
     * GA4 측정 ID 는 {@code G-XXXXXXXXXX}, Clarity 프로젝트 ID 는 소문자 영숫자다.
     */
    private static final java.util.regex.Pattern GA4 = java.util.regex.Pattern.compile("^G-[A-Z0-9]{4,20}$");
    // Clarity 프로젝트 ID 는 영숫자(보통 소문자 ~10자). 보안 경계는 "영숫자만"(< / 따옴표 등 inline
    // <script> 탈출 문자 차단)이고 길이는 보안 경계가 아니므로, 다양한 ID 길이를 수용하도록 3~32 로 둔다
    // (제품 결정 — 형식 오탈자보다 정당한 ID 거부를 피하는 것을 우선).
    private static final java.util.regex.Pattern CLARITY = java.util.regex.Pattern.compile("^[a-zA-Z0-9]{3,32}$");

    /** 이 서비스가 관할하는 고정 키 집합(home_layout·theme_config 제외). */
    private static final Set<String> MANAGED_KEYS = Set.of(
            KEY_SITE_VERIFICATION, KEY_ANALYTICS, KEY_HEAD_SCRIPTS, KEY_BODY_SCRIPTS, KEY_ADSENSE, KEY_ADS_TXT,
            KEY_ROBOTS_TXT, KEY_BRANDING, KEY_BUSINESS_INFO, KEY_MEDIA_FORMAT, KEY_CACHE_CONFIG);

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
        String robotsTxt = readValue(rows.get(KEY_ROBOTS_TXT), new TypeReference<String>() {});
        BrandingConfig branding = readValue(rows.get(KEY_BRANDING), new TypeReference<BrandingConfig>() {});
        if (branding != null) {
            // reviewNav 키 누락(legacy 저장본) 시 코드 기본값으로 정규화(M22).
            branding = branding.withReviewNavDefaults();
        }
        BusinessInfo businessInfo = readValue(rows.get(KEY_BUSINESS_INFO), new TypeReference<BusinessInfo>() {});
        String mediaFormat = readValue(rows.get(KEY_MEDIA_FORMAT), new TypeReference<String>() {});
        CacheConfig cacheConfig = readValue(rows.get(KEY_CACHE_CONFIG), new TypeReference<CacheConfig>() {});
        return new SiteSettingsDto(
                verification == null ? List.of() : verification,
                analytics,
                headScripts == null ? List.of() : headScripts,
                bodyScripts == null ? List.of() : bodyScripts,
                adsense,
                adsTxt,
                robotsTxt,
                branding,
                businessInfo,
                mediaFormat == null ? DEFAULT_MEDIA_FORMAT : mediaFormat,
                cacheConfig == null ? CacheConfig.DEFAULT : cacheConfig.withDefaults());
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
            toSave.add(row(KEY_ANALYTICS, validateAnalytics(req.analytics())));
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
        if (req.robotsTxt() != null) {
            toSave.add(row(KEY_ROBOTS_TXT, validateRobotsTxt(req.robotsTxt())));
        }
        if (req.branding() != null) {
            toSave.add(row(KEY_BRANDING, validateBranding(req.branding())));
        }
        if (req.businessInfo() != null) {
            toSave.add(row(KEY_BUSINESS_INFO, validateBusinessInfo(req.businessInfo())));
        }
        if (req.mediaDefaultFormat() != null) {
            toSave.add(row(KEY_MEDIA_FORMAT, validateMediaFormat(req.mediaDefaultFormat())));
        }
        if (req.cacheConfig() != null) {
            toSave.add(row(KEY_CACHE_CONFIG, validateCacheConfig(req.cacheConfig())));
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
     * 애널리틱스 검증 (M2, security §6.1) — {@code ga4}/{@code clarity} 는 공개 페이지 inline
     * {@code <script>} 본문에 주입되므로 형식을 강제한다(비어있거나 null 은 미주입이라 허용). 미통과 시 422.
     */
    private AnalyticsConfig validateAnalytics(AnalyticsConfig a) {
        requireFormat(a.ga4(), GA4, "analytics.ga4", "GA4 측정 ID 형식이 올바르지 않습니다(예: G-XXXXXXXX).");
        requireFormat(a.clarity(), CLARITY, "analytics.clarity", "Clarity 프로젝트 ID 형식이 올바르지 않습니다.");
        // 검증은 trim 후 수행하므로, 저장본도 정규화(trim)해 검증 계약과 영속 상태를 일치시킨다
        // (validateMetaTag 의 normalize-then-store 패턴과 정합).
        return new AnalyticsConfig(trimOrNull(a.ga4()), trimOrNull(a.clarity()), a.excludeAdmin());
    }

    private static String trimOrNull(String v) {
        return v == null ? null : v.trim();
    }

    /**
     * 캐시 TTL 검증 (cache_config) — 두 값은 정수·허용 범위 내여야 한다. null 필드는 기본값으로 채워 저장한다
     * (부분 입력 허용). 범위 밖이면 422.
     */
    private CacheConfig validateCacheConfig(CacheConfig c) {
        CacheConfig filled = c.withDefaults();
        requireRange(filled.postMaxAge(), CACHE_POST_MIN, CACHE_POST_MAX,
                "cacheConfig.postMaxAge", "콘텐츠 캐시(초)는 " + CACHE_POST_MIN + "~" + CACHE_POST_MAX + " 범위여야 합니다.");
        requireRange(filled.rankingMaxAge(), CACHE_RANKING_MIN, CACHE_RANKING_MAX,
                "cacheConfig.rankingMaxAge", "인기순위 캐시(초)는 " + CACHE_RANKING_MIN + "~" + CACHE_RANKING_MAX + " 범위여야 합니다.");
        return filled;
    }

    private void requireRange(int value, int min, int max, String field, String message) {
        if (value < min || value > max) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), Map.of(field, message));
        }
    }

    /** 값이 있으면(공백 trim 후 비어있지 않으면) 패턴에 맞아야 한다 — 빈 값은 미설정으로 통과. */
    private void requireFormat(String value, java.util.regex.Pattern pattern, String field, String message) {
        if (value == null) {
            return;
        }
        String v = value.trim();
        if (!v.isEmpty() && !pattern.matcher(v).matches()) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), Map.of(field, message));
        }
    }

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

    /**
     * 브랜딩 검증 (M9.1) — {@code nameKo} 필수(공백 불가), {@code logoMode} 는 {@code monogram|image} enum,
     * {@code monogram} 은 (값이 있을 때) 1~2자. {@code logoUrl}·{@code faviconUrl} 은 non-null 이면
     * <b>업로드 경로({@code /uploads/} 시작)만</b> 허용한다(base64·외부 URL 금지 — BrandingConfig javadoc 불변식·
     * security 연계: faviconUrl→{@code <link rel=icon>}, logoUrl→{@code <img>}·JSON-LD {@code logo.url}).
     * 또 {@code logoMode=image} 면 {@code logoUrl} 이 필수다(image 인데 빈 logoUrl 저장 시 내부 불일치 방지).
     * 일반 텍스트라 metaTag 같은 HTML 검증은 하지 않는다. 하나라도 위반이면 422.
     */
    private BrandingConfig validateBranding(BrandingConfig b) {
        if (b.nameKo() == null || b.nameKo().isBlank()) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("branding.nameKo", "사이트명(한글)은 필수입니다."));
        }
        if (b.logoMode() == null || !LOGO_MODES.contains(b.logoMode())) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("branding.logoMode", "logoMode 는 monogram 또는 image 여야 합니다."));
        }
        if (b.monogram() != null && (b.monogram().isEmpty() || b.monogram().length() > 2)) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("branding.monogram", "모노그램은 1~2자여야 합니다."));
        }
        if (b.description() != null && b.description().length() > 200) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("branding.description", "사이트 설명은 200자 이하여야 합니다."));
        }
        if (b.tagline() != null && b.tagline().length() > 60) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("branding.tagline", "홈 제목 문구는 60자 이하여야 합니다."));
        }
        if (b.reviewNavLabel() != null && b.reviewNavLabel().trim().length() > 20) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("branding.reviewNavLabel", "리뷰 메뉴 이름은 20자 이하여야 합니다."));
        }
        requireUploadUrl(b.logoUrl(), "branding.logoUrl");
        requireUploadUrl(b.faviconUrl(), "branding.faviconUrl");
        if ("image".equals(b.logoMode()) && (b.logoUrl() == null || b.logoUrl().isBlank())) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("branding.logoUrl", "logoMode 가 image 면 업로드된 로고 URL 이 필요합니다."));
        }
        // 소셜 채널 URL(M25) — trim·공백→null 정규화 + http(s) 스킴 검증. 위반 시 422.
        SocialLinks social = normalizeSocialLinks(b.socialLinks());
        // reviewNav 기본값·trim·빈문자→기본 정규화 후 저장(M22). 누락(null) 시 enabled=true·label="리뷰".
        return new BrandingConfig(b.nameKo(), b.nameEn(), b.description(), b.tagline(), b.logoMode(), b.monogram(),
                b.logoUrl(), b.faviconUrl(), b.reviewNavEnabled(), b.reviewNavLabel(), social)
                .withReviewNavDefaults();
    }

    /** 업로드 이미지 URL 가드 — non-null 이면 {@code /uploads/} 로 시작해야 한다(base64·외부 URL 거부). null 은 허용. */
    private void requireUploadUrl(String url, String field) {
        if (url != null && !url.startsWith("/uploads/")) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of(field, "업로드된 이미지 URL(/uploads/...)만 허용됩니다."));
        }
    }

    /**
     * 소셜 채널 링크 정규화 (M25) — 각 URL trim·공백→null. non-null 이면 {@code http(s)://} 스킴만 허용(≤300자).
     * 위반 시 422(VALIDATION_FAILED + 채널별 필드 키). 모든 채널이 비면 {@code null}(저장본에서 키 생략 효과).
     */
    private SocialLinks normalizeSocialLinks(SocialLinks s) {
        if (s == null) {
            return null;
        }
        String x = requireSocialUrl(s.x(), "branding.socialLinks.x");
        String youtube = requireSocialUrl(s.youtube(), "branding.socialLinks.youtube");
        String instagram = requireSocialUrl(s.instagram(), "branding.socialLinks.instagram");
        String facebook = requireSocialUrl(s.facebook(), "branding.socialLinks.facebook");
        String threads = requireSocialUrl(s.threads(), "branding.socialLinks.threads");
        String tiktok = requireSocialUrl(s.tiktok(), "branding.socialLinks.tiktok");
        String naverBlog = requireSocialUrl(s.naverBlog(), "branding.socialLinks.naverBlog");
        String kakaoChannel = requireSocialUrl(s.kakaoChannel(), "branding.socialLinks.kakaoChannel");
        if (x == null && youtube == null && instagram == null && facebook == null && threads == null
                && tiktok == null && naverBlog == null && kakaoChannel == null) {
            return null;
        }
        return new SocialLinks(x, youtube, instagram, facebook, threads, tiktok, naverBlog, kakaoChannel);
    }

    /**
     * 단일 소셜 URL 검증 — null·공백이면 null(미설정). 값이 있으면 trim 후 {@code http://}·{@code https://} 시작 +
     * ≤300자만 허용한다(javascript:·data: 등 위장 스킴·과길이 거부 — 저장 XSS 방어). 위반 시 422.
     */
    private String requireSocialUrl(String url, String field) {
        if (url == null) {
            return null;
        }
        String trimmed = url.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > 300) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of(field, "링크는 300자 이하여야 합니다."));
        }
        String lower = trimmed.toLowerCase(java.util.Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of(field, "http:// 또는 https:// 로 시작하는 링크만 허용됩니다."));
        }
        return trimmed;
    }

    /**
     * 사업자 정보 검증 — 전 필드 선택(optional). 비사업자 운영자가 법적 페이지 {{토큰}} 채우려고 가짜
     * 사업자 정보를 넣을 필요가 없도록 필수 강제를 제거한다(미설정 토큰은 공개 렌더에서 빈 문자열로 치환).
     * 일반 텍스트라 구조 검증도 없으므로 그대로 통과시킨다.
     */
    private BusinessInfo validateBusinessInfo(BusinessInfo b) {
        return b;
    }

    /**
     * 업로드 기본 저장 포맷 검증 (M11.2) — {@code webp|avif} 만 허용한다. {@code auto} 는 업로드 요청에서만
     * 의미가 있는 값(사이트 기본값으로 해석되는 대상)이고, {@code original} 은 사이트 기본 정책으로 부적절하므로
     * 둘 다 거부한다(422). 통과한 값을 그대로 저장한다.
     */
    /**
     * robots.txt 검증 — 평문이라 HTML/구조 검증은 없고 길이 상한만 강제한다(거대 입력 차단, 422).
     * 내용은 공개 {@code /robots.txt} route 가 그대로 서빙하되, 헤더가 아닌 응답 본문이라 헤더 인젝션은
     * 불가능하다. 전체 차단({@code Disallow: /}) 같은 의도적 정책은 운영자 책임으로 허용한다(프론트 경고).
     */
    private String validateRobotsTxt(String robotsTxt) {
        if (robotsTxt.length() > ROBOTS_TXT_MAX) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("robotsTxt", "robots.txt 본문은 " + ROBOTS_TXT_MAX + "자 이하여야 합니다."));
        }
        return robotsTxt;
    }

    private String validateMediaFormat(String format) {
        if (!MEDIA_FORMATS.contains(format)) {
            throw ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("mediaDefaultFormat", "기본 저장 포맷은 webp 또는 avif 여야 합니다."));
        }
        return format;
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
