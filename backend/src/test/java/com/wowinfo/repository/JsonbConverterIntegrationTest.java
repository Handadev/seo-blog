package com.wowinfo.repository;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.domain.jsonb.HomeLayout;
import com.wowinfo.domain.jsonb.HomeLayoutBlock;
import com.wowinfo.domain.jsonb.StringList;
import com.wowinfo.domain.jsonb.ThemeConfig;
import io.r2dbc.postgresql.codec.Json;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * JSONB 컨버터 DB 라운드트립 통합테스트 (T1.4-fix M#2) — Testcontainers PostgreSQL + Flyway V1/V2.
 * <p>
 * 단위 직렬화가 아니라 실제 PostgreSQL jsonb 컬럼을 경유한 저장→재조회 동등을 핀한다:
 * <ul>
 *   <li>Category.subTags — StringList 경로(엔티티 필드 컨버터): 비어있지 않은 값 라운드트립 + 빈 기본값(M#3)</li>
 *   <li>SiteSetting home_layout — HomeLayout(리스트) 파싱(V2 시드 행 직독)</li>
 *   <li>SiteSetting theme_config — ThemeConfig(JSON 객체 경로, 리스트 리더와 distinct) 파싱(V2 시드 행 직독)</li>
 * </ul>
 * site_setting.value 는 다형이라 엔티티 차원에선 {@link Json} 으로 보관 → 컨버터와 동일한 ObjectMapper 로
 * 키별 POJO 파싱을 검증한다(서비스 레이어가 수행할 해석 경로).
 */
class JsonbConverterIntegrationTest extends AbstractIntegrationTest {

    @Autowired CategoryRepository categoryRepository;
    @Autowired SiteSettingRepository siteSettingRepository;
    @Autowired ObjectMapper r2dbcObjectMapper;

    private Category newCategory(String slug, StringList subTags) {
        Category.CategoryBuilder b = Category.builder()
                .slug(slug)
                .name("테스트 카테고리")
                .color("oklch(0.62 0.15 250)")
                .sortOrder(99);
        if (subTags != null) {
            b.subTags(subTags);
        }
        return b.build();
    }

    @Test
    void category_subTags_nonEmpty_roundtrip() {
        StringList subTags = StringList.of("전기차", "신차", "자율주행");

        Mono<Category> flow = categoryRepository.save(newCategory("conv-roundtrip-nonempty", subTags))
                .map(Category::getId)
                .flatMap(categoryRepository::findById);

        StepVerifier.create(flow)
                .assertNext(c -> {
                    assertThat(c.getSubTags()).isNotNull();
                    assertThat(c.getSubTags().value())
                            .containsExactly("전기차", "신차", "자율주행");
                })
                .verifyComplete();
    }

    @Test
    void category_subTags_defaultsToEmpty_whenUnset() {
        // M#3: subTags 미설정 → @Builder.Default 로 StringList.empty() → INSERT 성공 + 빈 리스트(NOT NULL 위반 없음).
        Mono<Category> flow = categoryRepository.save(newCategory("conv-default-empty", null))
                .map(Category::getId)
                .flatMap(categoryRepository::findById);

        StepVerifier.create(flow)
                .assertNext(c -> {
                    assertThat(c.getSubTags()).isNotNull();
                    assertThat(c.getSubTags().value()).isEmpty();
                })
                .verifyComplete();
    }

    @Test
    void siteSetting_homeLayout_seed_parsesToHomeLayout() throws Exception {
        // V2 시드의 home_layout 행(Json)을 읽어 HomeLayout 으로 파싱 — 리스트 블록 구조 검증.
        Mono<HomeLayout> flow = siteSettingRepository.findById("home_layout")
                .map(SiteSetting::getValue)
                .map(this::parseHomeLayout);

        StepVerifier.create(flow)
                .assertNext(layout -> {
                    assertThat(layout.value()).isNotEmpty();
                    List<String> types = layout.value().stream().map(HomeLayoutBlock::type).toList();
                    assertThat(types).contains("hero", "feed", "ranking");
                    HomeLayoutBlock hero = layout.value().stream()
                            .filter(b -> b.type().equals("hero")).findFirst().orElseThrow();
                    assertThat(hero.enabled()).isTrue();
                    assertThat(hero.opts()).containsEntry("source", "auto");
                })
                .verifyComplete();
    }

    @Test
    void siteSetting_themeConfig_seed_parsesToThemeConfig() throws Exception {
        // V2 시드의 theme_config 행(Json)을 읽어 ThemeConfig 로 파싱 — JSON 객체 경로(리스트 리더와 distinct).
        Mono<ThemeConfig> flow = siteSettingRepository.findById("theme_config")
                .map(SiteSetting::getValue)
                .map(this::parseThemeConfig);

        StepVerifier.create(flow)
                .assertNext(theme -> {
                    assertThat(theme.preset()).isEqualTo("classic-amber");
                    assertThat(theme.tone()).isEqualTo("warm");
                    assertThat(theme.radius()).isEqualTo(14);
                    assertThat(theme.font()).isEqualTo("pretendard");
                    assertThat(theme.mode()).isEqualTo("light");
                    assertThat(theme.accent()).isNotBlank();
                })
                .verifyComplete();
    }

    private HomeLayout parseHomeLayout(Json json) {
        try {
            List<HomeLayoutBlock> blocks = r2dbcObjectMapper.readValue(
                    json.asArray(),
                    r2dbcObjectMapper.getTypeFactory()
                            .constructCollectionType(List.class, HomeLayoutBlock.class));
            return new HomeLayout(blocks);
        } catch (Exception e) {
            throw new RuntimeException("home_layout 파싱 실패", e);
        }
    }

    private ThemeConfig parseThemeConfig(Json json) {
        try {
            return r2dbcObjectMapper.readValue(json.asArray(), ThemeConfig.class);
        } catch (Exception e) {
            throw new RuntimeException("theme_config 파싱 실패", e);
        }
    }
}
