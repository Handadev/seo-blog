package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.security.AuthPrincipal;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.util.List;
import java.util.Map;

import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockAuthentication;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.springSecurity;

/**
 * 관리자 사이트 설정·홈 레이아웃·테마 API 통합테스트 (T7.4·T7.5, api-spec §5.6·§5.7·§5.8) — Testcontainers.
 * <p>
 * 인증은 {@code mockAuthentication} 으로 SUPER_ADMIN {@link AuthPrincipal}(시드 운영자 id=1) + {@code
 * ROLE_SUPER_ADMIN} 을 주입한다(설정/홈/테마는 SUPER_ADMIN 전용). 상태변경은 CSRF double-submit 쿠키==헤더 동반.
 * <p>
 * {@code site_setting}(home_layout·theme_config) 시드는 {@link AbstractIntegrationTest} 의 정리에서 보존되지만
 * PUT 으로 변형되므로, 이 클래스는 {@code @AfterEach} 로 V2 시드값을 복원해 타 클래스(ThemeIntegrationTest 등)
 * 와의 교차 오염을 막는다.
 */
class SettingsAdminIntegrationTest extends AbstractIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void setup() {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity())
                .configureClient()
                .build();
    }

    /** PUT 으로 변형한 site_setting(home_layout/theme_config) 및 카테고리 color 를 V2 시드로 복원. */
    @AfterEach
    void restoreSiteSettings() {
        db.sql("""
                UPDATE site_setting SET value = '[
                    {"type": "hero",     "enabled": true,  "opts": {"title": "헤드라인", "source": "auto"}},
                    {"type": "feed",     "enabled": true,  "opts": {"title": "최신 소식", "sort": "latest", "category": null, "postType": "all", "count": 6, "inAd": true}},
                    {"type": "ranking",  "enabled": true,  "opts": {"title": "많이 본", "count": 10}},
                    {"type": "grid",     "enabled": true,  "opts": {"title": "", "sort": "popular", "category": null, "postType": "all", "count": 6, "cols": 3}},
                    {"type": "newsletter","enabled": false, "opts": {"title": "구독", "desc": "새 글을 이메일로 받아보세요."}}
                ]'::jsonb WHERE key = 'home_layout'
                """).fetch().rowsUpdated().block();
        db.sql("""
                UPDATE site_setting SET value = '{
                    "preset": "classic-amber", "accent": "oklch(0.70 0.15 60)", "tone": "warm",
                    "radius": 14, "font": "pretendard", "mode": "light"
                }'::jsonb WHERE key = 'theme_config'
                """).fetch().rowsUpdated().block();
        // 메타·스크립트·광고 키는 시드에 없으므로 테스트가 만든 행을 제거.
        db.sql("DELETE FROM site_setting WHERE key IN "
                + "('site_verification','analytics','head_scripts','body_scripts','adsense_code','ads_txt',"
                + "'robots_txt','branding','business_info','media.default_format','cache_config')")
                .fetch().rowsUpdated().block();
        // 카테고리 color 시드 복원(theme write-through 테스트 격리).
        db.sql("UPDATE category SET color = 'oklch(0.62 0.15 250)' WHERE slug = 'car'")
                .fetch().rowsUpdated().block();
    }

    private WebTestClient superAdmin() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.SUPER_ADMIN);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")));
        return client.mutateWith(mockAuthentication(auth));
    }

    // ─────────────────────────────── §5.6 사이트 설정 ───────────────────────────────

    @Test
    void settings_putAndGet_roundTrip_noStore() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "siteVerification", List.of(Map.of(
                                "provider", "google",
                                "metaTag", "<meta name=\"google-site-verification\" content=\"abc123\" />")),
                        "analytics", Map.of("ga4", "G-XXXX", "clarity", "yyy", "excludeAdmin", true),
                        "headScripts", List.of("<script>console.log(1)</script>"),
                        "adsTxt", "google.com, pub-1234, DIRECT"))
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.siteVerification[0].provider").isEqualTo("google")
                .jsonPath("$.analytics.ga4").isEqualTo("G-XXXX")
                .jsonPath("$.analytics.excludeAdmin").isEqualTo(true)
                .jsonPath("$.headScripts[0]").isEqualTo("<script>console.log(1)</script>")
                .jsonPath("$.adsTxt").isEqualTo("google.com, pub-1234, DIRECT");

        // GET 으로 영속 확인.
        superAdmin().get().uri("/api/admin/settings")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.analytics.clarity").isEqualTo("yyy")
                .jsonPath("$.siteVerification[0].metaTag").value(v ->
                        org.assertj.core.api.Assertions.assertThat((String) v).startsWith("<meta"));
    }

    /** AC: <script> 포함 metaTag 는 422. */
    @Test
    void settings_metaTagWithScript_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("siteVerification", List.of(Map.of(
                        "provider", "evil",
                        "metaTag", "<meta name=\"x\" content=\"y\"><script>alert(1)</script>"))))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void settings_metaTagNotMeta_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("siteVerification", List.of(Map.of(
                        "provider", "x", "metaTag", "<div>not meta</div>"))))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    /** AC(M2): inline <script> 탈출 페이로드 ga4 는 422(GA4 형식 위반). */
    @Test
    void settings_analyticsGa4ScriptEscape_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("analytics", Map.of(
                        "ga4", "G-X\");</script><script>alert(1)</script>")))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** AC(M2): 영숫자 외 문자가 섞인 clarity 는 422. */
    @Test
    void settings_analyticsClarityInvalid_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("analytics", Map.of(
                        "clarity", "abc\");</script>")))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    /** robots.txt — raw 본문을 그대로 저장·round-trip. */
    @Test
    void settings_robotsTxt_putGet_roundTrip() {
        String body = "User-agent: *\nDisallow: /admin\nSitemap: https://example.com/sitemap.xml";
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("robotsTxt", body))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.robotsTxt").isEqualTo(body);

        // GET 으로 영속 확인.
        superAdmin().get().uri("/api/admin/settings")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.robotsTxt").isEqualTo(body);
    }

    /** robots.txt — 길이 상한 초과는 422. */
    @Test
    void settings_robotsTxt_tooLong_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("robotsTxt", "x".repeat(10001)))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** 캐시 설정 — 유효 범위면 200 으로 저장·round-trip. */
    @Test
    void settings_cacheConfig_putGet_roundTrip() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("cacheConfig", Map.of("postMaxAge", 7200, "rankingMaxAge", 120)))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.cacheConfig.postMaxAge").isEqualTo(7200)
                .jsonPath("$.cacheConfig.rankingMaxAge").isEqualTo(120);
    }

    /** 캐시 설정 — 범위 밖(rankingMaxAge 과대)은 422. */
    @Test
    void settings_cacheConfig_outOfRange_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("cacheConfig", Map.of("postMaxAge", 3600, "rankingMaxAge", 999999)))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    // ─────────────────────────────── M9.1·9.2 브랜딩·사업자정보 ───────────────────────────────

    /** AC(M9.1·9.2): branding·business_info PUT→GET 왕복 + 공개 GET /api/settings 노출. */
    @Test
    void branding_and_businessInfo_putGet_andPublicExposure() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "branding", Map.of(
                                "nameKo", "와우인포", "nameEn", "WowInfo",
                                "logoMode", "monogram", "monogram", "와",
                                "faviconUrl", "/uploads/favicon.png"),
                        "businessInfo", Map.of(
                                "companyName", "와우인포 주식회사", "ceo", "강동훈",
                                "bizRegNo", "123-45-67890", "mailOrderNo", "2026-서울강남-0001",
                                "address", "서울특별시 강남구", "email", "biz@wowinfo.com",
                                "phone", "02-1234-5678", "privacyOfficer", "강동훈")))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.branding.nameKo").isEqualTo("와우인포")
                .jsonPath("$.branding.logoMode").isEqualTo("monogram")
                .jsonPath("$.branding.monogram").isEqualTo("와")
                // reviewNav 키 누락 전송이라 코드 기본값으로 정규화돼 내려온다(M22).
                .jsonPath("$.branding.reviewNavEnabled").isEqualTo(true)
                .jsonPath("$.branding.reviewNavLabel").isEqualTo("리뷰")
                .jsonPath("$.businessInfo.companyName").isEqualTo("와우인포 주식회사")
                .jsonPath("$.businessInfo.bizRegNo").isEqualTo("123-45-67890");

        // 관리자 GET 영속 확인.
        superAdmin().get().uri("/api/admin/settings")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.branding.nameEn").isEqualTo("WowInfo")
                .jsonPath("$.businessInfo.email").isEqualTo("biz@wowinfo.com");

        // 공개 GET /api/settings 노출 확인(무인증).
        client.get().uri("/api/settings")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.branding.nameKo").isEqualTo("와우인포")
                .jsonPath("$.branding.faviconUrl").isEqualTo("/uploads/favicon.png")
                .jsonPath("$.businessInfo.ceo").isEqualTo("강동훈");
    }

    /** AC(M9.1): nameKo 빈값은 422. */
    @Test
    void branding_blankNameKo_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "   ", "logoMode", "monogram", "monogram", "W")))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** AC(M16): branding.description PUT→GET 왕복 + 공개 GET 노출. */
    @Test
    void branding_description_putGet_andPublicExposure() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "와우인포", "logoMode", "monogram", "monogram", "W",
                        "description", "자동차·IT 새 소식과 솔직한 리뷰")))
                .exchange()
                .expectStatus().isOk();

        superAdmin().get().uri("/api/admin/settings").exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.description").isEqualTo("자동차·IT 새 소식과 솔직한 리뷰");

        // 공개 GET /api/settings 에도 노출(branding 은 PUBLIC_KEY).
        client.get().uri("/api/settings").exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.description").isEqualTo("자동차·IT 새 소식과 솔직한 리뷰");
    }

    /** AC(M16): description 200자 초과는 422. */
    @Test
    void branding_descriptionTooLong_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "monogram", "monogram", "W",
                        "description", "가".repeat(201))))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** AC(M22): branding.reviewNav(노출 토글·이름) PUT→GET 왕복 + 공개 GET 노출. */
    @Test
    void branding_reviewNav_putGet_andPublicExposure() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "와우인포", "logoMode", "monogram", "monogram", "W",
                        "reviewNavEnabled", false, "reviewNavLabel", "체험기")))
                .exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.reviewNavEnabled").isEqualTo(false)
                .jsonPath("$.branding.reviewNavLabel").isEqualTo("체험기");

        // 관리자 GET 영속 확인.
        superAdmin().get().uri("/api/admin/settings").exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.reviewNavEnabled").isEqualTo(false)
                .jsonPath("$.branding.reviewNavLabel").isEqualTo("체험기");

        // 공개 GET /api/settings 노출 확인(branding 은 PUBLIC_KEY).
        client.get().uri("/api/settings").exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.reviewNavEnabled").isEqualTo(false)
                .jsonPath("$.branding.reviewNavLabel").isEqualTo("체험기");
    }

    /** AC(M25): branding.socialLinks PUT→GET 왕복(trim·공백→null 정규화) + 공개 GET 노출. */
    @Test
    void branding_socialLinks_putGet_andPublicExposure() {
        java.util.Map<String, String> social = new java.util.HashMap<>();
        social.put("x", "  https://x.com/wowinfo  "); // 공백은 trim
        social.put("youtube", "https://youtube.com/@wowinfo");
        social.put("instagram", "   "); // 공백만 → null
        social.put("naverBlog", "https://blog.naver.com/wowinfo");

        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "와우인포", "logoMode", "monogram", "monogram", "W",
                        "socialLinks", social)))
                .exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.socialLinks.x").isEqualTo("https://x.com/wowinfo")
                .jsonPath("$.branding.socialLinks.youtube").isEqualTo("https://youtube.com/@wowinfo")
                .jsonPath("$.branding.socialLinks.naverBlog").isEqualTo("https://blog.naver.com/wowinfo")
                .jsonPath("$.branding.socialLinks.instagram").doesNotExist();

        // 공개 GET /api/settings 노출 확인(branding 은 PUBLIC_KEY).
        client.get().uri("/api/settings").exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.socialLinks.x").isEqualTo("https://x.com/wowinfo")
                .jsonPath("$.branding.socialLinks.naverBlog").isEqualTo("https://blog.naver.com/wowinfo");
    }

    /** AC(M25): 소셜 URL 이 http(s) 스킴이 아니면(위장 스킴 등) 422. */
    @Test
    void branding_socialLink_nonHttpScheme_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "monogram", "monogram", "W",
                        "socialLinks", Map.of("x", "javascript:alert(1)"))))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** AC(M22): reviewNavLabel 빈 문자열은 기본값("리뷰")으로 정규화된다. */
    @Test
    void branding_reviewNavBlankLabel_fallsBackToDefault() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "와우인포", "logoMode", "monogram", "monogram", "W",
                        "reviewNavEnabled", true, "reviewNavLabel", "   ")))
                .exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.branding.reviewNavLabel").isEqualTo("리뷰");
    }

    /** AC(M22): reviewNavLabel 20자 초과는 422. */
    @Test
    void branding_reviewNavLabelTooLong_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "monogram", "monogram", "W",
                        "reviewNavLabel", "가".repeat(21))))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** AC(M9.1): logoMode enum 위반은 422. */
    @Test
    void branding_invalidLogoMode_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "video", "monogram", "W")))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    /** AC(M9.1): monogram 3자 이상은 422. */
    @Test
    void branding_monogramTooLong_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "monogram", "monogram", "ABC")))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    /** AC: 부분 갱신 — branding 만 PUT 해도 기존 business_info 키는 미변경. */
    @Test
    void settings_partialPut_doesNotTouchOtherKeys() {
        // 먼저 business_info 저장.
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("businessInfo", Map.of(
                        "companyName", "기존상호", "ceo", "기존대표",
                        "bizRegNo", "000-00-00000", "address", "기존주소", "email", "old@x.com")))
                .exchange()
                .expectStatus().isOk();

        // 이후 branding 만 PUT — business_info 는 보존돼야 한다.
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "새이름", "logoMode", "image", "logoUrl", "/uploads/logo.png")))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.branding.nameKo").isEqualTo("새이름")
                // 미전송 키는 기존값 보존.
                .jsonPath("$.businessInfo.companyName").isEqualTo("기존상호")
                .jsonPath("$.businessInfo.ceo").isEqualTo("기존대표");
    }

    /** team-fix(HIGH): logoUrl 이 /uploads/ 가 아닌 외부 URL 이면 422(base64/외부 URL 금지 불변식). */
    @Test
    void branding_logoUrlNotUploads_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "image",
                        "logoUrl", "https://evil.example.com/logo.png")))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** team-fix(HIGH): faviconUrl 이 data: base64 면 422. */
    @Test
    void branding_faviconUrlBase64_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "monogram", "monogram", "W",
                        "faviconUrl", "data:image/png;base64,AAAA")))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    /** team-fix(MED): logoMode=image 인데 logoUrl 이 없으면 422(저장 상태 일관성). */
    @Test
    void branding_imageModeWithoutLogoUrl_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("branding", Map.of(
                        "nameKo", "이름", "logoMode", "image")))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** 사업자 정보 전 필드 선택 — 부분 입력(email 만)도 200 으로 저장·round-trip(비사업자 허용). */
    @Test
    void businessInfo_partialFields_ok() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                // email 만 — companyName·ceo·bizRegNo·address 미입력이어도 422 아님(선택).
                .bodyValue(Map.of("businessInfo", Map.of("email", "only@x.com")))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.businessInfo.email").isEqualTo("only@x.com");
    }

    /** team-fix(MED): 핵심 5필드 모두 채우면 통과(선택 필드 생략 허용). */
    @Test
    void businessInfo_allRequiredFields_ok() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("businessInfo", Map.of(
                        "companyName", "상호", "ceo", "대표", "bizRegNo", "111-11-11111",
                        "address", "주소", "email", "ok@x.com")))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.businessInfo.companyName").isEqualTo("상호");
    }

    // ─────────────────────────────── M11.2 미디어 기본 포맷 ───────────────────────────────

    /** AC(M11.2): 부재 시 기본값 webp. */
    @Test
    void mediaDefaultFormat_absent_defaultsWebp() {
        superAdmin().get().uri("/api/admin/settings")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.mediaDefaultFormat").isEqualTo("webp");
    }

    /** AC(M11.2): avif 저장 PUT→GET 왕복. */
    @Test
    void mediaDefaultFormat_putAvif_roundTrip() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("mediaDefaultFormat", "avif"))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.mediaDefaultFormat").isEqualTo("avif");

        superAdmin().get().uri("/api/admin/settings")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.mediaDefaultFormat").isEqualTo("avif");
    }

    /** AC(M11.2): 허용 외 값(jpg)은 422. */
    @Test
    void mediaDefaultFormat_invalidJpg_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("mediaDefaultFormat", "jpg"))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** AC(M11.2): auto 는 사이트 기본값으로 부적절 — 422(업로드 요청에서만 의미). */
    @Test
    void mediaDefaultFormat_auto_returns422() {
        superAdmin().put().uri("/api/admin/settings")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("mediaDefaultFormat", "auto"))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    // ─────────────────────────────── §5.7 홈 레이아웃 ───────────────────────────────

    @Test
    void homeLayout_putAndGet_roundTrip() {
        superAdmin().put().uri("/api/admin/home-layout")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("blocks", List.of(
                        Map.of("type", "hero", "enabled", true,
                                "opts", Map.of("title", "메인", "source", "auto")),
                        Map.of("type", "ranking", "enabled", true,
                                "opts", Map.of("title", "많이 본", "count", 5)))))
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.blocks.length()").isEqualTo(2)
                .jsonPath("$.blocks[0].type").isEqualTo("hero")
                .jsonPath("$.blocks[1].opts.count").isEqualTo(5);
    }

    /** AC: 알 수 없는 opts 키는 422. */
    @Test
    void homeLayout_unknownOptsKey_returns422() {
        superAdmin().put().uri("/api/admin/home-layout")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("blocks", List.of(
                        Map.of("type", "ranking", "enabled", true,
                                "opts", Map.of("title", "x", "count", 5, "bogus", "nope")))))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void homeLayout_unknownBlockType_returns422() {
        superAdmin().put().uri("/api/admin/home-layout")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("blocks", List.of(
                        Map.of("type", "carousel", "enabled", true, "opts", Map.of()))))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    @Test
    void homeLayout_rankingCountOutOfRange_returns422() {
        superAdmin().put().uri("/api/admin/home-layout")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("blocks", List.of(
                        Map.of("type", "ranking", "enabled", true,
                                "opts", Map.of("title", "x", "count", 99)))))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    // ─────────────────────────────── §5.8 테마 ───────────────────────────────

    /** AC: theme PUT 후 category.color 갱신(write-through, X-2). */
    @Test
    void theme_putWritesThroughCatColor() {
        superAdmin().put().uri("/api/admin/theme")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "preset", "midnight-blue", "accent", "oklch(0.55 0.18 250)",
                        "tone", "cool", "radius", 8, "font", "serif", "mode", "dark",
                        "catColors", Map.of("car", "oklch(0.40 0.10 30)")))
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.preset").isEqualTo("midnight-blue")
                .jsonPath("$.radius").isEqualTo(8)
                // catColors 는 category.color 에서 조립되므로 write-through 결과가 반영되어야 한다.
                .jsonPath("$.catColors.car").isEqualTo("oklch(0.40 0.10 30)");

        // theme_config 에는 catColors 가 영속하지 않음 — DB 직접 확인.
        String themeJson = db.sql("SELECT value::text AS v FROM site_setting WHERE key = 'theme_config'")
                .map(row -> row.get("v", String.class)).one().block();
        org.assertj.core.api.Assertions.assertThat(themeJson).doesNotContain("catColors");

        // category.color 가 write-through 로 갱신됐는지 확인.
        String carColor = db.sql("SELECT color FROM category WHERE slug = 'car'")
                .map(row -> row.get("color", String.class)).one().block();
        org.assertj.core.api.Assertions.assertThat(carColor).isEqualTo("oklch(0.40 0.10 30)");
    }

    /** AC: preset enum 위반은 422. */
    @Test
    void theme_invalidPreset_returns422() {
        superAdmin().put().uri("/api/admin/theme")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "preset", "neon-overload", "accent", "oklch(0.5 0.1 0)",
                        "tone", "warm", "radius", 14, "font", "pretendard", "mode", "light"))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void theme_invalidRadius_returns422() {
        superAdmin().put().uri("/api/admin/theme")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "preset", "classic-amber", "accent", "oklch(0.7 0.15 60)",
                        "tone", "warm", "radius", 7, "font", "pretendard", "mode", "light"))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    /**
     * team-fix(MEDIUM): 부분 PUT(핵심 필드 일부만 전송)이 기존 theme_config 값으로 merge 되어,
     * 공개 getTheme() 이 null 필드 없는 온전한 ThemeConfig 를 반환하는지 회귀 검증(공개 CSS 토큰 손상 방지).
     */
    @Test
    void theme_partialPut_mergesWithExisting_noNullCoreFields() {
        // 시드 theme_config(preset=classic-amber, radius=14, font=pretendard ...) 위에 mode 만 갱신.
        superAdmin().put().uri("/api/admin/theme")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("mode", "dark"))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.mode").isEqualTo("dark")
                // 미전송 핵심 필드는 기존값 보존(null 아님).
                .jsonPath("$.preset").isEqualTo("classic-amber")
                .jsonPath("$.radius").isEqualTo(14)
                .jsonPath("$.font").isEqualTo("pretendard")
                .jsonPath("$.tone").isEqualTo("warm");

        // 공개 GET /api/theme 가 null 필드 없는 온전한 토큰을 반환(렌더 손상 회귀 방지).
        client.get().uri("/api/theme")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.preset").isEqualTo("classic-amber")
                .jsonPath("$.mode").isEqualTo("dark")
                .jsonPath("$.radius").isEqualTo(14)
                .jsonPath("$.font").isNotEmpty();
    }

    /** team-fix(MEDIUM): feed/grid/category count 범위 검증 — 과대값 422. */
    @Test
    void homeLayout_feedCountOutOfRange_returns422() {
        superAdmin().put().uri("/api/admin/home-layout")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("blocks", List.of(
                        Map.of("type", "feed", "enabled", true,
                                "opts", Map.of("title", "x", "sort", "latest", "count", 999)))))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** team-fix(MEDIUM): feed count 음수 422. */
    @Test
    void homeLayout_feedCountNegative_returns422() {
        superAdmin().put().uri("/api/admin/home-layout")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("blocks", List.of(
                        Map.of("type", "feed", "enabled", true,
                                "opts", Map.of("title", "x", "sort", "latest", "count", -1)))))
                .exchange()
                .expectStatus().isEqualTo(422);
    }
}
