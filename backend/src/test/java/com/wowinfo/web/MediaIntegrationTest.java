package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.Media;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.jsonb.UrlMap;
import com.wowinfo.repository.MediaRepository;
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
import reactor.test.StepVerifier;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockAuthentication;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.springSecurity;

/**
 * 미디어 라이브러리 API 통합테스트 (M13) — Testcontainers PostgreSQL.
 * <p>
 * 인증은 {@code mockAuthentication} 으로 EDITOR {@link AuthPrincipal}(시드 운영자 id=1) 주입(미디어는 EDITOR↑).
 * 검증: GET 페이징·검색, DELETE ref-count(참조 중 409·미참조 204), dedup(같은 hash+format=기존·다른 format=신규),
 * insert 라운드트립(variants JSONB). media 행은 {@code @AfterEach} 로 직접 정리(AbstractIntegrationTest 는
 * media 를 손대지 않음).
 */
class MediaIntegrationTest extends AbstractIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    @Autowired
    MediaRepository mediaRepository;

    WebTestClient client;

    @BeforeEach
    void setup() {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity())
                .configureClient()
                .build();
        exec("DELETE FROM media");
    }

    @AfterEach
    void cleanupMedia() {
        exec("DELETE FROM media");
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private WebTestClient editor() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.EDITOR);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_EDITOR")));
        return client.mutateWith(mockAuthentication(auth));
    }

    /** 테스트용 media 직접 저장(R2DBC 엔티티 — variants JSONB 컨버터 라운드트립 검증 겸용). */
    private Media insertMedia(String url, String filename, String alt, String format, String hash) {
        Media m = Media.builder()
                .url(url)
                .variants(new UrlMap(Map.of("thumb", url + "?t", "body", url)))
                .alt(alt)
                .width(800).height(600)
                .format(format)
                .sizeBytes(12345L)
                .contentHash(hash)
                .originalFilename(filename)
                .usage("body")
                .uploadedBy(1L)
                .build();
        return mediaRepository.save(m).block();
    }

    // ── insert 라운드트립 + dedup ──

    @Test
    void insert_roundTrip_variantsJsonb() {
        Media saved = insertMedia("/uploads/a.webp", "사진.webp", "대체", "webp", "h".repeat(64));
        assertThat(saved.getId()).isNotNull();

        Media loaded = mediaRepository.findById(saved.getId()).block();
        assertThat(loaded).isNotNull();
        assertThat(loaded.getVariants().value()).containsEntry("body", "/uploads/a.webp");
        assertThat(loaded.getFormat()).isEqualTo("webp");
        assertThat(loaded.getCreatedAt()).isNotNull();
    }

    @Test
    void dedup_sameHashAndFormat_returnsExisting() {
        String hash = "d".repeat(64);
        Media first = insertMedia("/uploads/d.webp", "f.webp", null, "webp", hash);

        Media found = mediaRepository.findByContentHashAndFormat(hash, "webp").block();
        assertThat(found).isNotNull();
        assertThat(found.getId()).isEqualTo(first.getId());
    }

    @Test
    void dedup_sameHashDifferentFormat_isSeparate() {
        String hash = "e".repeat(64);
        insertMedia("/uploads/e.webp", "f.webp", null, "webp", hash);
        // 같은 hash + 다른 포맷(avif) 은 별도 레코드로 허용(UNIQUE(content_hash, format)).
        Media avif = insertMedia("/uploads/e.avif", "f.avif", null, "avif", hash);
        assertThat(avif.getId()).isNotNull();

        Media foundWebp = mediaRepository.findByContentHashAndFormat(hash, "webp").block();
        Media foundAvif = mediaRepository.findByContentHashAndFormat(hash, "avif").block();
        assertThat(foundWebp).isNotNull();
        assertThat(foundAvif).isNotNull();
        assertThat(foundWebp.getId()).isNotEqualTo(foundAvif.getId());
    }

    @Test
    void dedup_uniqueConstraint_blocksDuplicateInsert() {
        String hash = "u".repeat(64);
        insertMedia("/uploads/u1.webp", "f1.webp", null, "webp", hash);
        Media dup = Media.builder()
                .url("/uploads/u2.webp").variants(UrlMap.empty())
                .width(1).height(1).format("webp").sizeBytes(1L).contentHash(hash).build();
        // 동일 (hash, format) 재삽입은 UNIQUE 위반 → R2DBC 가 에러.
        StepVerifier.create(mediaRepository.save(dup))
                .expectError()
                .verify();
    }

    // ── GET 페이징·검색 ──

    @Test
    void list_pagingNewestFirst() {
        insertMedia("/uploads/p1.webp", "first.webp", null, "webp", "1".repeat(64));
        insertMedia("/uploads/p2.webp", "second.webp", null, "webp", "2".repeat(64));
        insertMedia("/uploads/p3.webp", "third.webp", null, "webp", "3".repeat(64));

        editor().get().uri("/api/admin/media?page=0&size=2")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().cacheControl(org.springframework.http.CacheControl.noStore())
                .expectBody()
                .jsonPath("$.items.length()").isEqualTo(2)
                .jsonPath("$.total").isEqualTo(3)
                .jsonPath("$.page").isEqualTo(0)
                .jsonPath("$.size").isEqualTo(2)
                .jsonPath("$.hasMore").isEqualTo(true)
                // created_at DESC → 마지막 삽입(third)이 먼저.
                .jsonPath("$.items[0].filename").isEqualTo("third.webp");
    }

    @Test
    void list_lastPageHasMoreFalse() {
        insertMedia("/uploads/p1.webp", "a.webp", null, "webp", "1".repeat(64));
        insertMedia("/uploads/p2.webp", "b.webp", null, "webp", "2".repeat(64));

        editor().get().uri("/api/admin/media?page=1&size=2")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.items.length()").isEqualTo(0)
                .jsonPath("$.total").isEqualTo(2)
                .jsonPath("$.hasMore").isEqualTo(false);
    }

    @Test
    void list_searchByFilenameOrAlt() {
        insertMedia("/uploads/s1.webp", "여행사진.webp", "바다", "webp", "1".repeat(64));
        insertMedia("/uploads/s2.webp", "음식.webp", "맛집 풍경", "webp", "2".repeat(64));

        // filename ILIKE
        editor().get().uri("/api/admin/media?q=여행")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.total").isEqualTo(1)
                .jsonPath("$.items[0].filename").isEqualTo("여행사진.webp");

        // alt ILIKE
        editor().get().uri("/api/admin/media?q=맛집")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.total").isEqualTo(1)
                .jsonPath("$.items[0].alt").isEqualTo("맛집 풍경");
    }

    @Test
    void list_searchEscapesLikeWildcards() {
        insertMedia("/uploads/w1.webp", "50%할인.webp", null, "webp", "1".repeat(64));
        insertMedia("/uploads/w2.webp", "normal.webp", null, "webp", "2".repeat(64));

        // '%' 는 리터럴로 취급되어 "50%" 만 매칭(전체 매칭 오작동 없음). uriBuilder 로 인코딩 위임.
        editor().get().uri(b -> b.path("/api/admin/media").queryParam("q", "%").build())
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.total").isEqualTo(1)
                .jsonPath("$.items[0].filename").isEqualTo("50%할인.webp");
    }

    // ── DELETE ref-count ──

    @Test
    void delete_unreferenced_returns204() {
        Media m = insertMedia("/uploads/del.webp", "x.webp", null, "webp", "1".repeat(64));

        editor().delete().uri("/api/admin/media/" + m.getId())
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isNoContent();

        assertThat(mediaRepository.findById(m.getId()).block()).isNull();
    }

    @Test
    void delete_referencedByPostBody_returns409() {
        Media m = insertMedia("/uploads/ref.webp", "x.webp", null, "webp", "1".repeat(64));
        // 어느 글 본문이든 이 url 을 참조하면 삭제 차단.
        insertPostWithBody("ref-post", "<p>본문</p><img src=\"/uploads/ref.webp\">");

        editor().delete().uri("/api/admin/media/" + m.getId())
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("CONFLICT");

        // 차단됐으므로 레코드는 남아있어야 한다.
        assertThat(mediaRepository.findById(m.getId()).block()).isNotNull();
    }

    @Test
    void delete_notFound_returns404() {
        editor().delete().uri("/api/admin/media/999999")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isNotFound();
    }

    // ── M17 북마크: 토글·필터·노출 ──

    @Test
    void mediaItem_exposesBookmarkedField() {
        insertMedia("/uploads/bm.webp", "x.webp", null, "webp", "1".repeat(64));

        editor().get().uri("/api/admin/media")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.items[0].bookmarked").isEqualTo(false);
    }

    @Test
    void bookmark_toggleTrue_persistsAndReturns200() {
        Media m = insertMedia("/uploads/t.webp", "x.webp", null, "webp", "1".repeat(64));

        editor().patch().uri("/api/admin/media/" + m.getId() + "/bookmark")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("bookmarked", true))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.id").isEqualTo(m.getId().intValue())
                .jsonPath("$.bookmarked").isEqualTo(true);

        assertThat(mediaRepository.findById(m.getId()).block().isBookmarked()).isTrue();
    }

    @Test
    void bookmark_toggleFalse_clearsFlag() {
        Media m = insertMedia("/uploads/f.webp", "x.webp", null, "webp", "1".repeat(64));
        editor().patch().uri("/api/admin/media/" + m.getId() + "/bookmark")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("bookmarked", true))
                .exchange().expectStatus().isOk();

        editor().patch().uri("/api/admin/media/" + m.getId() + "/bookmark")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("bookmarked", false))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.bookmarked").isEqualTo(false);

        assertThat(mediaRepository.findById(m.getId()).block().isBookmarked()).isFalse();
    }

    @Test
    void bookmark_notFound_returns404() {
        editor().patch().uri("/api/admin/media/999999/bookmark")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("bookmarked", true))
                .exchange()
                .expectStatus().isNotFound();
    }

    @Test
    void list_bookmarkedFilter_returnsOnlyBookmarked() {
        Media a = insertMedia("/uploads/b1.webp", "alpha.webp", null, "webp", "1".repeat(64));
        insertMedia("/uploads/b2.webp", "beta.webp", null, "webp", "2".repeat(64));
        bookmark(a.getId());

        editor().get().uri("/api/admin/media?bookmarked=true")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.total").isEqualTo(1)
                .jsonPath("$.items[0].id").isEqualTo(a.getId().intValue())
                .jsonPath("$.items[0].bookmarked").isEqualTo(true);

        // bookmarked 생략 시 전체.
        editor().get().uri("/api/admin/media")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.total").isEqualTo(2);
    }

    @Test
    void list_bookmarkedFilter_combinesWithQuery() {
        Media a = insertMedia("/uploads/q1.webp", "여행사진.webp", null, "webp", "1".repeat(64));
        Media b = insertMedia("/uploads/q2.webp", "여행메모.webp", null, "webp", "2".repeat(64));
        insertMedia("/uploads/q3.webp", "여행기타.webp", null, "webp", "3".repeat(64));
        bookmark(a.getId());
        bookmark(b.getId());

        // q=여행 으로 3건 매칭이지만 북마크 필터로 a·b 2건만.
        editor().get().uri("/api/admin/media?q=여행&bookmarked=true")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.total").isEqualTo(2);
    }

    @Test
    void bookmark_missingField_returns422() {
        // 빈 바디({}) → bookmarked=null → VALIDATION_FAILED 422 (무음 false 해제 방지, #1).
        Media m = insertMedia("/uploads/v.webp", "x.webp", null, "webp", "1".repeat(64));

        editor().patch().uri("/api/admin/media/" + m.getId() + "/bookmark")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of())
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void bookmark_csrfMissing_returns403() {
        // CSRF 헤더/쿠키 없이 PATCH → 403 CSRF_FAILED (CSRF 필터 회귀 가드, #2).
        Media m = insertMedia("/uploads/c.webp", "x.webp", null, "webp", "2".repeat(64));

        editor().patch().uri("/api/admin/media/" + m.getId() + "/bookmark")
                // csrf_token 쿠키·X-CSRF-Token 헤더 모두 생략.
                .bodyValue(Map.of("bookmarked", true))
                .exchange()
                .expectStatus().isForbidden()
                .expectBody()
                .jsonPath("$.error.code").isEqualTo("CSRF_FAILED");
    }

    private void bookmark(Long id) {
        editor().patch().uri("/api/admin/media/" + id + "/bookmark")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of("bookmarked", true))
                .exchange().expectStatus().isOk();
    }

    private void insertPostWithBody(String slug, String body) {
        long carId = db.sql("SELECT id FROM category WHERE slug = 'car'")
                .map(row -> row.get("id", Long.class)).one().block();
        db.sql("""
                INSERT INTO post (slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                VALUES (:slug, 'ARTICLE', :cat, 'PUBLISHED', 'STANDARD', :slug, :body,
                        1, 0, CAST('2026-06-10T00:00:00Z' AS timestamptz), true)
                """)
                .bind("slug", slug).bind("cat", carId).bind("body", body)
                .fetch().rowsUpdated().block();
    }
}
