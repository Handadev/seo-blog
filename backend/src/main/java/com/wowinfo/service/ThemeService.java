package com.wowinfo.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.domain.jsonb.HomeLayoutBlock;
import com.wowinfo.domain.jsonb.ThemeConfig;
import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.web.dto.HomeLayoutDto;
import com.wowinfo.web.dto.ThemeConfigDto;
import com.wowinfo.web.error.ApiException;
import io.r2dbc.postgresql.codec.Json;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 홈 레이아웃·테마 서비스 (api-spec §4.7·§4.8, data-model §6.6~6.7).
 * <p>
 * {@code site_setting} 의 다형 JSONB({@code value}=io.r2dbc Json)를 키별로 해석한다. SiteSetting.value 는
 * 타입별 카리어 컨버터가 자동 적용되지 않는 일반 {@link Json} 이라 여기서 {@link ObjectMapper} 로 직접
 * 역직렬화한다(R2dbcConfig 의 {@code r2dbcObjectMapper} 재사용).
 * <ul>
 *   <li>home-layout: {@code home_layout} value(JSONB 배열) → blocks. enabled=false·기간 밖 ad 블록도
 *       그대로 포함(필터는 프론트 — Q-API-3 (b) 확정).</li>
 *   <li>theme: {@code theme_config} value(영속 키 6개) + {@code category.color} 로 조립한 catColors(X-2).
 *       catColors 는 theme_config 에 영속하지 않으므로 카테고리에서 {@code {slug: color}} 로 합성한다.</li>
 * </ul>
 */
@Service
public class ThemeService {

    private static final String KEY_HOME_LAYOUT = "home_layout";
    private static final String KEY_THEME_CONFIG = "theme_config";

    private final SiteSettingRepository siteSettingRepository;
    private final CategoryRepository categoryRepository;
    private final ObjectMapper objectMapper;

    public ThemeService(SiteSettingRepository siteSettingRepository,
                        CategoryRepository categoryRepository,
                        ObjectMapper r2dbcObjectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.categoryRepository = categoryRepository;
        this.objectMapper = r2dbcObjectMapper;
    }

    /**
     * 홈 블록 구성 (§4.7). {@code {blocks: [...]}}. 설정 행이 없거나 value 가 비면 빈 blocks.
     * enabled=false·기간 밖 ad 블록도 그대로 응답(클라이언트 렌더 판정, Q-API-3).
     */
    public Mono<HomeLayoutDto> getHomeLayout() {
        return siteSettingRepository.findById(KEY_HOME_LAYOUT)
                .map(this::readBlocks)
                .map(HomeLayoutDto::new)
                .defaultIfEmpty(new HomeLayoutDto(List.of()));
    }

    /**
     * 사이트 테마 (§4.8). theme_config 영속 키 6개 + category.color 로 조립한 catColors.
     * theme_config 행이 없으면 404 — 시드(V2)로 항상 존재 전제(부재는 설정 누락 이상상황).
     */
    public Mono<ThemeConfigDto> getTheme() {
        Mono<ThemeConfig> config = siteSettingRepository.findById(KEY_THEME_CONFIG)
                .map(this::readThemeConfig)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()));
        Mono<Map<String, String>> catColors = categoryRepository
                .findAllByOrderBySortOrderAscIdAsc()
                .collectList()
                .map(ThemeService::toCatColors);
        return Mono.zip(config, catColors, ThemeService::toDto);
    }

    // ── JSONB 역직렬화 ────────────────────────────────────────────────────

    private List<HomeLayoutBlock> readBlocks(SiteSetting setting) {
        Json value = setting.getValue();
        if (value == null) {
            return List.of();
        }
        try {
            List<HomeLayoutBlock> blocks =
                    objectMapper.readValue(value.asArray(), new TypeReference<List<HomeLayoutBlock>>() {});
            return blocks == null ? List.of() : blocks;
        } catch (IOException e) {
            throw new UncheckedIOException("home_layout JSONB 역직렬화 실패", e);
        }
    }

    private ThemeConfig readThemeConfig(SiteSetting setting) {
        Json value = setting.getValue();
        if (value == null) {
            throw new UncheckedIOException("theme_config value 가 비어 있음",
                    new IOException("null jsonb"));
        }
        try {
            return objectMapper.readValue(value.asArray(), ThemeConfig.class);
        } catch (IOException e) {
            throw new UncheckedIOException("theme_config JSONB 역직렬화 실패", e);
        }
    }

    // ── 조립 ──────────────────────────────────────────────────────────────

    /** category.color → {slug: color} (X-2). color 가 null 인 행은 제외. */
    private static Map<String, String> toCatColors(List<Category> categories) {
        Map<String, String> map = new LinkedHashMap<>();
        for (Category c : categories) {
            if (c.getColor() != null) {
                map.put(c.getSlug(), c.getColor());
            }
        }
        return map;
    }

    private static ThemeConfigDto toDto(ThemeConfig c, Map<String, String> catColors) {
        return new ThemeConfigDto(
                c.preset(),
                c.accent(),
                c.tone(),
                c.radius(),
                c.font(),
                c.mode(),
                catColors);
    }
}
