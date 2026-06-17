package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.CacheControl;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.time.Duration;

/**
 * GET /api/categories 통합테스트 (api-spec §4.5) — Testcontainers PostgreSQL.
 * <p>
 * V2 시드의 카테고리 3종(car/it/news, sort_order 1/2/3)이 sort 순서대로 응답되는지 검증한다.
 * 별도 셋업 없이 시드만 사용.
 */
class CategoryIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    ApplicationContext context;

    WebTestClient client;

    @BeforeEach
    void setUp() {
        client = WebTestClient.bindToApplicationContext(context).build();
    }

    @Test
    void list_returnsSeedCategoriesInSortOrder() {
        client.get().uri("/api/categories")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(
                        CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic())
                .expectBody()
                .jsonPath("$.content.length()").isEqualTo(3)
                .jsonPath("$.content[0].slug").isEqualTo("car")
                .jsonPath("$.content[0].name").isEqualTo("자동차")
                .jsonPath("$.content[0].color").isEqualTo("oklch(0.62 0.15 250)")
                .jsonPath("$.content[0].sortOrder").isEqualTo(1)
                .jsonPath("$.content[1].slug").isEqualTo("it")
                .jsonPath("$.content[2].slug").isEqualTo("news")
                // subTags 기본 [] 포함, description 은 null 허용
                .jsonPath("$.content[0].subTags").isArray()
                .jsonPath("$.content[0].subTags.length()").isEqualTo(0)
                // layout 기본 [] 포함(M20.2) — 비어있으면 프론트가 기본 페이지 렌더.
                .jsonPath("$.content[0].layout").isArray()
                .jsonPath("$.content[0].layout.length()").isEqualTo(0);
    }
}
