package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * GET /api/home-layout · GET /api/theme 통합테스트 (api-spec §4.7·§4.8) — Testcontainers PostgreSQL.
 * <p>
 * V2 시드의 {@code home_layout}(블록 5종, newsletter enabled=false 포함)·{@code theme_config}(영속 키 6개)와
 * 카테고리 3종(car/it/news)을 사용한다. catColors 는 category.color 에서 조립되는지(X-2) 검증한다.
 */
class ThemeIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    WebTestClient client;

    @BeforeEach
    void setUp() {
        client = WebTestClient.bindToApplicationContext(context).build();
    }

    @Test
    void homeLayout_returnsSeedBlocks_includingDisabled() {
        client.get().uri("/api/home-layout")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(
                        org.springframework.http.CacheControl.maxAge(java.time.Duration.ofSeconds(60)).cachePublic())
                .expectBody()
                // 시드 블록 5종: hero/feed/ranking/grid/newsletter — 순서·토글 그대로
                .jsonPath("$.blocks.length()").isEqualTo(5)
                .jsonPath("$.blocks[0].type").isEqualTo("hero")
                .jsonPath("$.blocks[0].enabled").isEqualTo(true)
                .jsonPath("$.blocks[1].type").isEqualTo("feed")
                .jsonPath("$.blocks[2].type").isEqualTo("ranking")
                .jsonPath("$.blocks[3].type").isEqualTo("grid")
                // enabled=false 블록도 포함(필터는 프론트 — Q-API-3)
                .jsonPath("$.blocks[4].type").isEqualTo("newsletter")
                .jsonPath("$.blocks[4].enabled").isEqualTo(false)
                // opts 보존
                .jsonPath("$.blocks[0].opts.title").isEqualTo("헤드라인");
    }

    @Test
    void theme_returnsPersistedKeys_andCatColorsFromCategories() {
        client.get().uri("/api/theme")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(
                        org.springframework.http.CacheControl.maxAge(java.time.Duration.ofSeconds(60)).cachePublic())
                .expectBody()
                // 영속 키 6개
                .jsonPath("$.preset").isEqualTo("classic-amber")
                .jsonPath("$.accent").isEqualTo("oklch(0.70 0.15 60)")
                .jsonPath("$.tone").isEqualTo("warm")
                .jsonPath("$.radius").isEqualTo(14)
                .jsonPath("$.font").isEqualTo("pretendard")
                .jsonPath("$.mode").isEqualTo("light")
                // catColors 는 category.color 에서 조립(X-2) — 3종 slug→color
                .jsonPath("$.catColors.car").isEqualTo("oklch(0.62 0.15 250)")
                .jsonPath("$.catColors.it").isEqualTo("oklch(0.64 0.16 160)")
                .jsonPath("$.catColors.news").isEqualTo("oklch(0.62 0.10 30)");
    }
}
