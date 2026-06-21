package com.wowinfo.service.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.domain.jsonb.ThemeConfig;
import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.service.ThemeService;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.web.dto.ThemeConfigDto;
import com.wowinfo.web.dto.admin.theme.ThemeWriteRequest;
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
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 테마 관리 서비스 (api-spec §5.8, data-model §6.7, X-2) — SUPER_ADMIN 전용.
 * <p>
 * GET 은 공개 {@link ThemeService#getTheme()} 와 동일(theme_config 6키 + category.color 로 조립한 catColors).
 * PUT 은 enum 검증(preset/tone/radius/font/mode) 후 {@code theme_config} 6키만 영속하고, {@code catColors} 는
 * <b>영속하지 않는다</b> — 들어온 {@code {slug: color}} 를 {@code category.color} 로 write-through 한다(단방향,
 * category 가 단일 소스 X-2/D-4). 저장 후 {@link CacheInvalidationService#invalidateAll}("theme-saved")로
 * 전 페이지를 무효화한다(테마는 전 페이지 CSS 토큰 영향).
 */
@Service
public class ThemeAdminService {

    static final String KEY_THEME_CONFIG = "theme_config";

    private static final Set<String> PRESETS = Set.of(
            "classic-amber", "midnight-blue", "forest", "rose-magazine", "monochrome", "sunset-coral");
    private static final Set<String> TONES = Set.of("warm", "neutral", "cool");
    private static final Set<Integer> RADII = Set.of(0, 8, 14, 20);
    private static final Set<String> FONTS = Set.of("pretendard", "system", "serif");
    private static final Set<String> MODES = Set.of("light", "dark");

    /**
     * 색상 값 화이트리스트 (H1) — {@code accent}·{@code catColors} 값은 검증 없이 공개 {@code <style>} 블록
     * (tokensToCss → dangerouslySetInnerHTML)으로 주입되므로, CSS 컨텍스트를 탈출하는 자유 문자열
     * (예: {@code red}</style><script>…})을 거부한다. UI 가 생성하는 형식만 허용한다: {@code oklch(...)}
     * (프리셋·스와치·시드), {@code #rrggbb}(네이티브 컬러피커), 보수적으로 {@code rgb()}/색 키워드.
     * {@code <}, {@code >}, {@code {}}, {@code ;}, 따옴표 등 탈출 문자는 어느 분기에도 포함되지 않는다.
     */
    private static final java.util.regex.Pattern COLOR = java.util.regex.Pattern.compile(
            "^(#[0-9a-fA-F]{3,8}|oklch\\([0-9.%\\s/]+\\)|rgba?\\([0-9.,%\\s/]+\\)|[a-zA-Z]{1,20})$");

    private final SiteSettingRepository siteSettingRepository;
    private final CategoryRepository categoryRepository;
    private final ThemeService themeService;
    private final CacheInvalidationService cacheInvalidation;
    private final CurrentAdmin currentAdmin;
    private final TransactionalOperator tx;
    private final ObjectMapper objectMapper;

    public ThemeAdminService(SiteSettingRepository siteSettingRepository,
                             CategoryRepository categoryRepository,
                             ThemeService themeService,
                             CacheInvalidationService cacheInvalidation,
                             CurrentAdmin currentAdmin,
                             TransactionalOperator tx,
                             ObjectMapper r2dbcObjectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.categoryRepository = categoryRepository;
        this.themeService = themeService;
        this.cacheInvalidation = cacheInvalidation;
        this.currentAdmin = currentAdmin;
        this.tx = tx;
        this.objectMapper = r2dbcObjectMapper;
    }

    /** 테마 조회 (§5.8 GET) — 공개와 동일(catColors 는 category.color 에서 조립). */
    public Mono<ThemeConfigDto> getTheme() {
        return themeService.getTheme();
    }

    /**
     * 테마 저장 (§5.8 PUT) — enum 검증 → theme_config 6키 영속 + catColors write-through → 전체 무효화.
     * catColors 의 미지 slug 는 무시한다(카테고리만 단일 소스 — 새 카테고리 생성은 카테고리 API 책임).
     */
    public Mono<ThemeConfigDto> updateTheme(ThemeWriteRequest req) {
        validate(req);

        return currentAdmin.requireId().flatMap(adminId ->
                siteSettingRepository.findById(KEY_THEME_CONFIG)
                        .map(Optional::of)
                        .defaultIfEmpty(Optional.empty())
                        .flatMap(existingRow -> {
                            // 부분 갱신 안전성(§5.8) — 요청의 null 핵심 필드는 기존 theme_config 값으로 보존한다.
                            // 프론트가 전체를 보낸다는 비계약 가정에 의존하지 않으므로, 공개 getTheme() 이 null
                            // ThemeConfig 를 역직렬화해 CSS 토큰 렌더가 깨지는 회귀를 막는다.
                            ThemeConfig base = existingRow.map(this::readExisting).orElse(null);
                            ThemeConfig merged = merge(base, req);

                            boolean exists = existingRow.isPresent();
                            SiteSetting setting = SiteSetting.builder()
                                    .key(KEY_THEME_CONFIG)
                                    .value(toJson(merged))
                                    .updatedAt(OffsetDateTime.now())
                                    .updatedBy(adminId)
                                    .build();
                            if (!exists) {
                                setting.asNew();
                            }
                            Mono<Void> work = siteSettingRepository.save(setting)
                                    .then(writeThroughCatColors(req.catColors()));
                            return work.as(tx::transactional)
                                    .then(cacheInvalidation.invalidateAll("theme-saved"))
                                    .then(getTheme());
                        }));
    }

    /** 요청을 기존 config 위에 병합 — 요청 필드가 null 이면 기존값(없으면 null)을 유지한다. */
    private ThemeConfig merge(ThemeConfig base, ThemeWriteRequest req) {
        return new ThemeConfig(
                pick(req.preset(), base == null ? null : base.preset()),
                pick(req.accent(), base == null ? null : base.accent()),
                pick(req.tone(), base == null ? null : base.tone()),
                req.radius() != null ? req.radius() : (base == null ? null : base.radius()),
                pick(req.font(), base == null ? null : base.font()),
                pick(req.mode(), base == null ? null : base.mode()));
    }

    private static String pick(String requested, String fallback) {
        return requested != null ? requested : fallback;
    }

    private ThemeConfig readExisting(SiteSetting setting) {
        if (setting.getValue() == null) {
            return null;
        }
        try {
            return objectMapper.readValue(setting.getValue().asArray(), ThemeConfig.class);
        } catch (IOException e) {
            throw new UncheckedIOException("theme_config JSONB 역직렬화 실패", e);
        }
    }

    /**
     * catColors write-through (X-2) — {@code {slug: color}} 의 각 항목을 {@code category.color} 로 갱신한다.
     * slug 가 없는(미지) 항목은 건너뛴다. theme_config 에는 저장하지 않는다.
     */
    private Mono<Void> writeThroughCatColors(Map<String, String> catColors) {
        if (catColors == null || catColors.isEmpty()) {
            return Mono.empty();
        }
        return Flux.fromIterable(catColors.entrySet())
                .concatMap(entry -> categoryRepository.findBySlug(entry.getKey())
                        .flatMap(category -> {
                            category.setColor(entry.getValue());
                            return categoryRepository.save(category);
                        }))
                .then();
    }

    // ─────────────────────────────── 검증 (§6.7) ───────────────────────────────

    // 패키지-프라이빗 — 색상/enum 검증 단위테스트(ThemeAdminServiceValidationTest)에서 직접 호출.
    void validate(ThemeWriteRequest req) {
        if (req == null) {
            throw fail("theme", "본문이 필요합니다.");
        }
        // preset 은 "프리셋 해제(커스텀 색)" 상태를 빈 문자열로 표현한다(프론트 theme/page.tsx 가 커스텀 변경 시
        // preset:"" 전송) — 빈값을 미지정으로 허용한다. tone/font/mode 는 빈값이 의미 없으므로 엄격 유지.
        requireEnum(req.preset(), PRESETS, "preset", true);
        requireEnumInt(req.radius(), RADII, "radius");
        requireEnum(req.tone(), TONES, "tone");
        requireEnum(req.font(), FONTS, "font");
        requireEnum(req.mode(), MODES, "mode");
        // H1 — accent 와 catColors 값은 공개 <style> 로 주입되므로 색상 형식만 허용한다.
        requireColor(req.accent(), "accent");
        if (req.catColors() != null) {
            req.catColors().forEach((slug, color) -> requireColor(color, "catColors." + slug));
        }
    }

    /** 색상 값 검증 (H1) — 비어있지 않으면 {@link #COLOR} 형식에 맞아야 한다. */
    private void requireColor(String value, String field) {
        if (value != null && !value.isBlank() && !COLOR.matcher(value.trim()).matches()) {
            throw fail(field, "허용되지 않은 색상 값입니다.");
        }
    }

    private void requireEnum(String value, Set<String> allowed, String field) {
        requireEnum(value, allowed, field, false);
    }

    /**
     * enum 화이트리스트 검증. {@code value==null} 은 미지정으로 허용한다(부분 변경 — 기존값 유지 의도는
     * 프론트가 전체 전송으로 처리). {@code allowBlank=true} 면 빈/공백 문자열도 미지정으로 허용한다
     * (preset 의 "프리셋 해제" 상태).
     */
    private void requireEnum(String value, Set<String> allowed, String field, boolean allowBlank) {
        if (value == null || (allowBlank && value.isBlank())) {
            return;
        }
        if (!allowed.contains(value)) {
            throw fail(field, "허용되지 않은 값입니다: " + value);
        }
    }

    private void requireEnumInt(Integer value, Set<Integer> allowed, String field) {
        if (value == null) {
            return;
        }
        if (!allowed.contains(value)) {
            throw fail(field, "허용되지 않은 값입니다: " + value);
        }
    }

    private static ApiException fail(String field, String message) {
        return ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), Map.of(field, message));
    }

    private Json toJson(ThemeConfig config) {
        try {
            return Json.of(objectMapper.writeValueAsBytes(config));
        } catch (IOException e) {
            throw new UncheckedIOException("theme_config JSONB 직렬화 실패", e);
        }
    }
}
