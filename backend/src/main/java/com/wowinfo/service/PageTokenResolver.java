package com.wowinfo.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.web.dto.admin.settings.BrandingConfig;
import com.wowinfo.web.dto.admin.settings.BusinessInfo;
import org.jsoup.nodes.Entities;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 페이지 본문 토큰 치환 서비스 (M21.2) — 공개 {@code GET /api/pages/{slug}} 전용.
 * <p>
 * 시스템/일반 페이지 본문의 {@code {{토큰}}} 을 settings({@code branding}/{@code business_info})의 값으로
 * 치환한다. 사업자정보·사이트명을 무재배포로 갱신하면서도 본문은 한 벌(토큰)로 유지하기 위한 것이다.
 * <p>
 * 토큰: {@code {{siteName}}}(branding.nameKo) · {@code {{companyName}}} · {@code {{ceo}}} ·
 * {@code {{bizRegNo}}} · {@code {{email}}} · {@code {{phone}}} · {@code {{address}}} ·
 * {@code {{privacyOfficer}}} · {@code {{mailOrderNo}}}(business_info.*). 미설정/미정의 토큰은 빈 문자열.
 * <p>
 * <b>보안</b>: 치환값은 일반 텍스트라 {@link Entities#escape} 로 HTML 특수문자를 이스케이프한다
 * (settings 값에 {@code <script>} 등이 들어와도 본문 HTML 구조에 주입되지 않게 차단 — 저장 XSS).
 * 본문 자체는 이미 {@code HtmlSanitizer} 를 통과해 저장됐으므로 토큰만 치환·이스케이프하면 충분하다.
 * <p>
 * 관리(편집) 경로는 raw 본문(토큰 그대로)을 내려야 하므로 이 서비스를 거치지 않는다.
 */
@Service
public class PageTokenResolver {

    static final String KEY_BRANDING = "branding";
    static final String KEY_BUSINESS_INFO = "business_info";

    /** {@code {{token}}} — 토큰명은 영숫자만(임의 마크업·중첩 차단). */
    private static final Pattern TOKEN = Pattern.compile("\\{\\{\\s*([A-Za-z0-9]+)\\s*}}");

    private final SiteSettingRepository siteSettingRepository;
    private final ObjectMapper objectMapper;

    public PageTokenResolver(SiteSettingRepository siteSettingRepository, ObjectMapper r2dbcObjectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.objectMapper = r2dbcObjectMapper;
    }

    /**
     * 본문의 토큰을 settings 값으로 치환한다. settings 미존재/역직렬화 가능 범위에서 graceful — 토큰 맵이
     * 비면(=설정 없음) 모든 토큰이 빈 문자열로 치환된다(법적 페이지가 깨지지 않도록 자리만 비움).
     */
    public Mono<String> resolve(String body) {
        if (body == null || body.indexOf("{{") < 0) {
            return Mono.justOrEmpty(body);
        }
        return loadTokens().map(tokens -> substitute(body, tokens));
    }

    /** branding/business_info 두 키를 읽어 토큰명→값 맵을 만든다(없는 키/필드는 미포함=빈문자 치환). */
    private Mono<Map<String, String>> loadTokens() {
        return siteSettingRepository.findAllById(java.util.List.of(KEY_BRANDING, KEY_BUSINESS_INFO))
                .collectMap(SiteSetting::getKey)
                .map(rows -> {
                    Map<String, String> tokens = new LinkedHashMap<>();
                    BrandingConfig branding = readValue(rows.get(KEY_BRANDING),
                            new TypeReference<BrandingConfig>() {});
                    BusinessInfo biz = readValue(rows.get(KEY_BUSINESS_INFO),
                            new TypeReference<BusinessInfo>() {});
                    if (branding != null) {
                        put(tokens, "siteName", branding.nameKo());
                    }
                    if (biz != null) {
                        put(tokens, "companyName", biz.companyName());
                        put(tokens, "ceo", biz.ceo());
                        put(tokens, "bizRegNo", biz.bizRegNo());
                        put(tokens, "email", biz.email());
                        put(tokens, "phone", biz.phone());
                        put(tokens, "address", biz.address());
                        put(tokens, "privacyOfficer", biz.privacyOfficer());
                        put(tokens, "mailOrderNo", biz.mailOrderNo());
                    }
                    return tokens;
                });
    }

    private static void put(Map<String, String> tokens, String name, String value) {
        tokens.put(name, value == null ? "" : value);
    }

    /** 토큰을 이스케이프한 값으로 치환. 알 수 없는/미설정 토큰은 빈 문자열. */
    private String substitute(String body, Map<String, String> tokens) {
        Matcher m = TOKEN.matcher(body);
        StringBuilder out = new StringBuilder(body.length());
        while (m.find()) {
            String name = m.group(1);
            String value = tokens.getOrDefault(name, "");
            m.appendReplacement(out, Matcher.quoteReplacement(Entities.escape(value)));
        }
        m.appendTail(out);
        return out.toString();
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
