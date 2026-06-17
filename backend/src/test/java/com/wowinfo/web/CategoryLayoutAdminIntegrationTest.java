package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.security.AuthPrincipal;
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
 * 카테고리별 레이아웃(M20.2) 통합테스트 — 저장·검증·공개 노출.
 * <p>
 * AC: layout 저장(홈빌더 블록)·관리/공개 응답 반영 · 블록 검증(type allowlist·opts 화이트리스트) 422 ·
 * 빈 layout 폴백([]). 인증은 SUPER_ADMIN(SecurityConfig 가 /api/admin/categories 를 hasRole(SUPER_ADMIN) 강제),
 * 상태변경은 CSRF double-submit 동반.
 */
class CategoryLayoutAdminIntegrationTest extends AbstractIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;

    @BeforeEach
    void setup() {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity()).configureClient().build();
    }

    private WebTestClient admin() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.SUPER_ADMIN);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")));
        return client.mutateWith(mockAuthentication(auth));
    }

    /** 유효 layout 블록 저장 → 관리 응답 + 공개 응답에 동형 노출({type,enabled,opts}). */
    @Test
    void category_create_withLayout_savesAndExposesPublicly() {
        Map<String, Object> feedBlock = Map.of(
                "type", "feed", "enabled", true,
                "opts", Map.of("title", "최신", "sort", "latest", "postType", "all", "count", 6));
        Map<String, Object> rankingBlock = Map.of(
                "type", "ranking", "enabled", true, "opts", Map.of("title", "인기", "count", 5));

        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "slug", "ev", "name", "전기차", "color", "oklch(0.62 0.15 250)",
                        "layout", List.of(feedBlock, rankingBlock)))
                .exchange()
                .expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.layout.length()").isEqualTo(2)
                .jsonPath("$.layout[0].type").isEqualTo("feed")
                .jsonPath("$.layout[0].enabled").isEqualTo(true)
                .jsonPath("$.layout[0].opts.count").isEqualTo(6)
                .jsonPath("$.layout[1].type").isEqualTo("ranking");

        // 공개 GET /api/categories 에도 동형 노출.
        client.get().uri("/api/categories")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content[?(@.slug=='ev')].layout.length()").isEqualTo(2)
                .jsonPath("$.content[?(@.slug=='ev')].layout[0].type").isEqualTo("feed");
    }

    /** 수정으로 layout 교체 — 새 블록만 남는다. */
    @Test
    void category_update_replacesLayout() {
        long id = createBare("repl", "교체");

        admin().put().uri("/api/admin/categories/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "repl", "name", "교체", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(Map.of("type", "newsletter", "enabled", true,
                                "opts", Map.of("title", "구독")))))
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.layout.length()").isEqualTo(1)
                .jsonPath("$.layout[0].type").isEqualTo("newsletter");
    }

    /** 빈/누락 layout → [] 폴백(검증 통과). */
    @Test
    void category_create_withoutLayout_defaultsToEmpty() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "plain", "name", "기본", "color", "oklch(0.5 0.1 100)"))
                .exchange().expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.layout").isArray()
                .jsonPath("$.layout.length()").isEqualTo(0);
    }

    /** 알 수 없는 블록 type → 422(홈빌더와 동일 검증). */
    @Test
    void category_layout_unknownType_returns422() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "badtype", "name", "잘못", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(Map.of("type", "evil", "enabled", true))))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** 미허용 opts 키 → 422. */
    @Test
    void category_layout_unknownOptsKey_returns422() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "badopts", "name", "잘못옵션", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(Map.of("type", "ranking", "enabled", true,
                                "opts", Map.of("hacked", "x")))))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** opts 값 enum 위반(feed.sort) → 422. */
    @Test
    void category_layout_invalidOptsEnum_returns422() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "badenum", "name", "잘못enum", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(Map.of("type", "feed", "enabled", true,
                                "opts", Map.of("sort", "nonsense")))))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** postList 블록 저장 + 공개 노출(M23 — display=grid). */
    @Test
    void category_postListBlock_savesAndExposesPublicly() {
        Map<String, Object> postList = Map.of(
                "type", "postList", "enabled", true,
                "opts", Map.of("display", "grid", "title", "글 목록"));

        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "slug", "plgrid", "name", "글목록", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(postList)))
                .exchange()
                .expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.layout.length()").isEqualTo(1)
                .jsonPath("$.layout[0].type").isEqualTo("postList")
                .jsonPath("$.layout[0].opts.display").isEqualTo("grid");

        client.get().uri("/api/categories")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content[?(@.slug=='plgrid')].layout[0].type").isEqualTo("postList");
    }

    /** postList display 미지정 허용(프론트 기본값 list 위임). */
    @Test
    void category_postListBlock_displayOmitted_ok() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "slug", "pldefault", "name", "기본글목록", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(Map.of("type", "postList", "enabled", true,
                                "opts", Map.of("title", "글 목록")))))
                .exchange().expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.layout[0].type").isEqualTo("postList");
    }

    /** postList 잘못된 display 값 → 422. */
    @Test
    void category_postListBlock_invalidDisplay_returns422() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "plbad", "name", "잘못표시", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(Map.of("type", "postList", "enabled", true,
                                "opts", Map.of("display", "carousel")))))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    /** postList 미허용 opts 키 → 422. */
    @Test
    void category_postListBlock_unknownOptsKey_returns422() {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", "plbadkey", "name", "잘못키", "color", "oklch(0.5 0.1 100)",
                        "layout", List.of(Map.of("type", "postList", "enabled", true,
                                "opts", Map.of("count", 5)))))
                .exchange().expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    private long createBare(String slug, String name) {
        admin().post().uri("/api/admin/categories")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("slug", slug, "name", name, "color", "oklch(0.5 0.1 100)"))
                .exchange().expectStatus().isCreated();
        return idOf(slug);
    }

    private long idOf(String slug) {
        return db.sql("SELECT id FROM category WHERE slug = :slug").bind("slug", slug)
                .map(row -> row.get("id", Long.class)).one().block();
    }
}
