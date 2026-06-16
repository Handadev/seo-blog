package com.wowinfo.web;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.Media;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.jsonb.UrlMap;
import com.wowinfo.repository.MediaRepository;
import com.wowinfo.security.AuthPrincipal;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockAuthentication;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.springSecurity;

/**
 * orphan 미디어 GC 통합테스트 (M14) — Testcontainers PostgreSQL + 임시 upload dir.
 * <p>
 * 검증: 참조집합 정확(body/cover/og/site_setting 각각·variant url 보존)·보존기간 가드(N일 미만 미참조 미삭제)·
 * dryRun=true 미삭제(리포트만)·dryRun=false 미참조 레코드+orphan 파일만 삭제·참조 파일 보존·SUPER_ADMIN 인가
 * (EDITOR 403). 임시 upload dir 은 정적 @DynamicPropertySource 로 격리한다(LocalStorageService 가 생성자에서 읽음).
 */
class MediaGcIntegrationTest extends AbstractIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    /** LocalStorageService 가 생성자에서 읽으므로 정적·컨텍스트 생성 전에 확정해야 한다. */
    static Path uploadDir;

    @BeforeAll
    static void prepareDir() throws IOException {
        uploadDir = Files.createTempDirectory("wowinfo-gc-test");
    }

    @DynamicPropertySource
    static void uploadProps(DynamicPropertyRegistry registry) {
        // createTempDirectory 는 즉시 생성되지 않을 수 있어 supplier 안에서 보장.
        registry.add("app.upload.dir", () -> {
            try {
                if (uploadDir == null) {
                    uploadDir = Files.createTempDirectory("wowinfo-gc-test");
                }
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
            return uploadDir.toString();
        });
        registry.add("app.upload.public-base-url", () -> "/uploads");
        registry.add("app.media.gc.retention-days", () -> "0"); // 기본 테스트는 보존기간 가드 미적용.
    }

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    @Autowired
    MediaRepository mediaRepository;

    @Autowired
    com.wowinfo.service.admin.MediaGcService mediaGcService;

    WebTestClient client;

    @BeforeEach
    void setup() throws IOException {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity())
                .configureClient()
                .build();
        exec("DELETE FROM media");
        // upload dir 비우기(이전 테스트 잔재 제거).
        if (Files.isDirectory(uploadDir)) {
            try (var paths = Files.walk(uploadDir)) {
                paths.filter(Files::isRegularFile).forEach(p -> {
                    try {
                        Files.deleteIfExists(p);
                    } catch (IOException ignored) {
                    }
                });
            }
        }
    }

    @AfterEach
    void cleanupMedia() {
        exec("DELETE FROM media");
        // 기본 site_setting(시드 2종) 외 테스트가 추가한 키 정리.
        exec("DELETE FROM site_setting WHERE key NOT IN ('home_layout', 'theme_config')");
    }

    private void exec(String sql) {
        db.sql(sql).fetch().rowsUpdated().block();
    }

    private WebTestClient superAdmin() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.SUPER_ADMIN);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")));
        return client.mutateWith(mockAuthentication(auth));
    }

    private WebTestClient editor() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.EDITOR);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_EDITOR")));
        return client.mutateWith(mockAuthentication(auth));
    }

    /** media 레코드 + 실제 디스크 파일(base + variants) 생성. createdAt 은 DB default(now) — 보존기간 0 이면 삭제 후보. */
    private Media insertMediaWithFiles(String baseKey, String thumbKey, String hash) throws IOException {
        writeFile(baseKey, 100);
        writeFile(thumbKey, 50);
        Media m = Media.builder()
                .url("/uploads/" + baseKey)
                .variants(new UrlMap(Map.of("thumb", "/uploads/" + thumbKey, "body", "/uploads/" + baseKey)))
                .width(800).height(600)
                .format("webp")
                .sizeBytes(100L)
                .contentHash(hash)
                .originalFilename(baseKey)
                .usage("body")
                .uploadedBy(1L)
                .build();
        return mediaRepository.save(m).block();
    }

    /** 임시 upload dir 안에 더미 파일 생성(주어진 바이트 수). */
    private void writeFile(String key, int bytes) throws IOException {
        Path p = uploadDir.resolve(key);
        Files.createDirectories(p.getParent());
        Files.write(p, new byte[bytes]);
    }

    private void insertSiteSetting(String key, String json) {
        db.sql("INSERT INTO site_setting (key, value) VALUES (:k, CAST(:v AS jsonb)) "
                        + "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value")
                .bind("k", key).bind("v", json)
                .fetch().rowsUpdated().block();
    }

    private void insertPost(String slug, String body, String cover, String og) {
        long carId = db.sql("SELECT id FROM category WHERE slug = 'car'")
                .map(row -> row.get("id", Long.class)).one().block();
        db.sql("""
                INSERT INTO post (slug, type, category_id, status, layout, title, body,
                                  cover_image, og_image, author_id, view_count, published_at, robots_index)
                VALUES (:slug, 'ARTICLE', :cat, 'PUBLISHED', 'STANDARD', :slug, :body,
                        :cover, :og, 1, 0, CAST('2026-06-10T00:00:00Z' AS timestamptz), true)
                """)
                .bind("slug", slug).bind("cat", carId).bind("body", body)
                .bind("cover", cover == null ? "" : cover)
                .bind("og", og == null ? "" : og)
                .fetch().rowsUpdated().block();
    }

    /** 시드 관리자(id=1)의 avatar 를 업로드 URL 로 설정. @AfterEach 에서 NULL 로 복원. */
    private void setUserAvatar(String url) {
        db.sql("UPDATE admin_user SET avatar = :url WHERE id = 1")
                .bind("url", url).fetch().rowsUpdated().block();
    }

    @AfterEach
    void restoreAvatar() {
        db.sql("UPDATE admin_user SET avatar = NULL WHERE id = 1")
                .fetch().rowsUpdated().block();
    }

    // ── 참조집합 정확성: 글 본문/커버/OG/설정·variant ──

    @Test
    void dryRun_referencedByAdminUserAvatar_preserved() throws IOException {
        // admin_user.avatar 는 업로드 미디어 URL 을 직접 저장 → 참조집합에 포함돼야 한다(보안 리뷰 HIGH).
        // 아바타 전용(글/설정에 없음) 미디어가 삭제되지 않는지 검증.
        Media avatar = insertMediaWithFiles("av/profile.webp", "av/profile-t.webp", "9".repeat(64));
        Media unused = insertMediaWithFiles("av/unused.webp", "av/unused-t.webp", "f".repeat(64));
        setUserAvatar("/uploads/av/profile.webp");

        superAdmin().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                // 아바타 참조 미디어는 보존 → 미참조는 unused 1건만.
                .jsonPath("$.unreferencedRecords").isEqualTo(1)
                .jsonPath("$.sampleRecords[0].id").isEqualTo(unused.getId().intValue());

        // 실삭제 경로: 아바타 레코드·파일 보존, unused 삭제.
        superAdmin().post().uri("/api/admin/media/gc?dryRun=false")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.deletedRecords").isEqualTo(1);

        assertThat(mediaRepository.findById(avatar.getId()).block()).isNotNull();
        assertThat(mediaRepository.findById(unused.getId()).block()).isNull();
    }

    @Test
    void dryRun_referencedByPostBody_preserved() throws IOException {
        Media used = insertMediaWithFiles("a/used.webp", "a/used-thumb.webp", "1".repeat(64));
        Media unused = insertMediaWithFiles("a/unused.webp", "a/unused-thumb.webp", "2".repeat(64));
        insertPost("p1", "<p><img src=\"/uploads/a/used.webp\"></p>", null, null);

        superAdmin().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.dryRun").isEqualTo(true)
                .jsonPath("$.unreferencedRecords").isEqualTo(1)
                .jsonPath("$.deletedRecords").isEqualTo(0)
                .jsonPath("$.sampleRecords[0].id").isEqualTo(unused.getId().intValue());

        // dryRun 은 아무것도 삭제 안 함.
        assertThat(mediaRepository.findById(used.getId()).block()).isNotNull();
        assertThat(mediaRepository.findById(unused.getId()).block()).isNotNull();
    }

    @Test
    void dryRun_referencedByVariantUrl_preserved() throws IOException {
        // 본문이 base 가 아닌 variant(thumb) url 만 참조해도 레코드 전체 보존(M14-D1).
        Media m = insertMediaWithFiles("v/base.webp", "v/thumb.webp", "3".repeat(64));
        insertPost("p2", "<p><img src=\"/uploads/v/thumb.webp\"></p>", null, null);

        superAdmin().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.unreferencedRecords").isEqualTo(0);

        assertThat(mediaRepository.findById(m.getId()).block()).isNotNull();
    }

    @Test
    void dryRun_referencedByCoverOgAndSetting_preserved() throws IOException {
        Media cover = insertMediaWithFiles("c/cover.webp", "c/cover-t.webp", "4".repeat(64));
        Media og = insertMediaWithFiles("o/og.webp", "o/og-t.webp", "5".repeat(64));
        Media logo = insertMediaWithFiles("s/logo.webp", "s/logo-t.webp", "6".repeat(64));
        Media unused = insertMediaWithFiles("u/x.webp", "u/x-t.webp", "7".repeat(64));

        insertPost("p3", "<p>본문</p>", "/uploads/c/cover.webp", "/uploads/o/og.webp");
        insertSiteSetting("branding", "{\"logo\":\"/uploads/s/logo.webp\",\"nameKo\":\"와우\"}");

        superAdmin().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                // cover·og·logo 보존 → 미참조는 unused 1건만.
                .jsonPath("$.unreferencedRecords").isEqualTo(1)
                .jsonPath("$.sampleRecords[0].id").isEqualTo(unused.getId().intValue());

        assertThat(mediaRepository.findById(cover.getId()).block()).isNotNull();
        assertThat(mediaRepository.findById(og.getId()).block()).isNotNull();
        assertThat(mediaRepository.findById(logo.getId()).block()).isNotNull();
    }

    // ── 보존기간 가드(레코드) — 서비스에 retention-days 직접 전달 ──

    @Test
    void retentionGuard_recentUnreferencedRecordSkipped() throws IOException {
        // 방금 만든 미참조 레코드는 created_at(now)이 7일 미만 → retention=7 이면 제외(작성 중 보호, D4).
        Media recent = insertMediaWithFiles("r/recent.webp", "r/recent-t.webp", "8".repeat(64));

        var report = mediaGcService.runGc(false, 7).block();
        assertThat(report).isNotNull();
        assertThat(report.deletedRecords()).isZero();
        assertThat(report.unreferencedRecords()).isZero();
        assertThat(report.skippedRecent()).isEqualTo(1);

        // 보존기간 미만이라 레코드·파일 보존.
        assertThat(mediaRepository.findById(recent.getId()).block()).isNotNull();
        assertThat(Files.exists(uploadDir.resolve("r/recent.webp"))).isTrue();
    }

    // ── dryRun=false 실삭제: 미참조 레코드 + orphan 파일만, 참조분 보존 ──

    @Test
    void realDelete_removesUnreferencedAndOrphan_preservesReferenced() throws IOException {
        Media used = insertMediaWithFiles("d/used.webp", "d/used-t.webp", "a".repeat(64));
        Media unused = insertMediaWithFiles("d/unused.webp", "d/unused-t.webp", "b".repeat(64));
        insertPost("p4", "<p><img src=\"/uploads/d/used.webp\"></p>", null, null);

        // media 레코드 없는 순수 orphan 디스크 파일.
        writeFile("stray/orphan.webp", 200);
        // 본문이 참조하는, 레코드 없는 스트레이 파일(보존돼야 함).
        writeFile("stray/referenced.webp", 80);
        insertPost("p5", "<p><img src=\"/uploads/stray/referenced.webp\"></p>", null, null);

        superAdmin().post().uri("/api/admin/media/gc?dryRun=false")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.dryRun").isEqualTo(false)
                .jsonPath("$.deletedRecords").isEqualTo(1)
                // unused base+thumb(2) + orphan(1) = 3 파일 삭제.
                .jsonPath("$.deletedFiles").isEqualTo(3)
                // Fix1: freedBytes = 실파일 크기 합산. unused base(100)+thumb(50) + orphan(200) = 350.
                .jsonPath("$.freedBytes").isEqualTo(100 + 50 + 200);

        // 미참조 레코드·파일 삭제.
        assertThat(mediaRepository.findById(unused.getId()).block()).isNull();
        assertThat(Files.exists(uploadDir.resolve("d/unused.webp"))).isFalse();
        assertThat(Files.exists(uploadDir.resolve("d/unused-t.webp"))).isFalse();
        assertThat(Files.exists(uploadDir.resolve("stray/orphan.webp"))).isFalse();

        // 참조 레코드·파일 보존.
        assertThat(mediaRepository.findById(used.getId()).block()).isNotNull();
        assertThat(Files.exists(uploadDir.resolve("d/used.webp"))).isTrue();
        assertThat(Files.exists(uploadDir.resolve("stray/referenced.webp"))).isTrue();
    }

    @Test
    void retentionGuard_recentOrphanFileSkipped() throws IOException {
        // 순수 orphan 파일의 mtime 이 보존기간 미만(cutoff 이후)이면 제외(D4 — 파일 mtime 기준).
        // retention-days=0 이라 cutoff=now → mtime 을 미래로 밀면 recent 로 분류돼 보존됨을 검증.
        writeFile("recent/o.webp", 10);
        Files.setLastModifiedTime(uploadDir.resolve("recent/o.webp"),
                FileTime.from(Instant.now().plus(1, ChronoUnit.HOURS)));

        superAdmin().post().uri("/api/admin/media/gc?dryRun=false")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.orphanFiles").isEqualTo(0)
                .jsonPath("$.skippedRecent").isEqualTo(1);

        assertThat(Files.exists(uploadDir.resolve("recent/o.webp"))).isTrue();
    }

    // ── Fix3 회귀: 중첩 JSONB 블록 이미지·review_detail.verdict_summary ──

    @Test
    void dryRun_referencedByNestedSiteSettingJsonb_preserved() throws IOException {
        // home_layout 블록 안에 이미지 URL 이 깊이 중첩돼 있어도 value::text 캐스팅으로 보존돼야 한다.
        Media block = insertMediaWithFiles("hl/block.webp", "hl/block-t.webp", "b1".repeat(32));
        Media unused = insertMediaWithFiles("hl/unused.webp", "hl/unused-t.webp", "b2".repeat(32));

        // home_layout 시드 키를 블록 이미지 URL 포함하도록 덮어씀.
        insertSiteSetting("home_layout",
                "[{\"type\":\"image_banner\",\"imageUrl\":\"/uploads/hl/block.webp\"}]");

        superAdmin().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.unreferencedRecords").isEqualTo(1)
                .jsonPath("$.sampleRecords[0].id").isEqualTo(unused.getId().intValue());

        assertThat(mediaRepository.findById(block.getId()).block()).isNotNull();
    }

    @Test
    void dryRun_referencedByReviewDetailVerdictSummary_preserved() throws IOException {
        // review_detail.verdict_summary 에 /uploads URL 이 있으면 보존돼야 한다(Fix3 신규 소스).
        Media verdict = insertMediaWithFiles("vd/verdict.webp", "vd/verdict-t.webp", "c1".repeat(32));
        Media unused = insertMediaWithFiles("vd/unused.webp", "vd/unused-t.webp", "c2".repeat(32));

        // review type post + review_detail 삽입.
        long carId = db.sql("SELECT id FROM category WHERE slug = 'car'")
                .map(row -> row.get("id", Long.class)).one().block();
        db.sql("""
                INSERT INTO post (slug, type, category_id, status, layout, title, body,
                                  author_id, view_count, published_at, robots_index)
                VALUES ('rv1', 'REVIEW', :cat, 'PUBLISHED', 'STANDARD', 'rv1', '',
                        1, 0, CAST('2026-06-10T00:00:00Z' AS timestamptz), true)
                """).bind("cat", carId).fetch().rowsUpdated().block();
        long postId = db.sql("SELECT id FROM post WHERE slug = 'rv1'")
                .map(row -> row.get("id", Long.class)).one().block();
        db.sql("""
                INSERT INTO review_detail (post_id, overall_score, verdict_summary)
                VALUES (:pid, 4.5, :vs)
                """)
                .bind("pid", postId)
                .bind("vs", "이 이미지를 참고: /uploads/vd/verdict.webp")
                .fetch().rowsUpdated().block();

        superAdmin().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.unreferencedRecords").isEqualTo(1)
                .jsonPath("$.sampleRecords[0].id").isEqualTo(unused.getId().intValue());

        assertThat(mediaRepository.findById(verdict.getId()).block()).isNotNull();
    }

    // ── Fix2: 동시 실행 가드 — 실삭제 중 두 번째 호출은 409 ──

    @Test
    void concurrentRealDelete_returns409() throws IOException {
        // 가드(AtomicBoolean)를 직접 세팅해 "실행 중" 상태를 시뮬레이션한다.
        // MediaGcService 의 running 필드에 직접 접근(패키지 외라 reflection 사용).
        try {
            var field = com.wowinfo.service.admin.MediaGcService.class
                    .getDeclaredField("running");
            field.setAccessible(true);
            var running = (java.util.concurrent.atomic.AtomicBoolean) field.get(mediaGcService);
            running.set(true); // 실행 중 상태로 강제 설정.
            try {
                superAdmin().post().uri("/api/admin/media/gc?dryRun=false")
                        .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                        .exchange()
                        .expectStatus().isEqualTo(409);
            } finally {
                running.set(false); // 반드시 해제(다른 테스트 오염 방지).
            }
        } catch (NoSuchFieldException | IllegalAccessException e) {
            throw new AssertionError("running 필드 접근 실패", e);
        }
    }

    // ── M17-D2: 북마크된 미참조 레코드는 GC 에서 제외 ──

    @Test
    void dryRun_bookmarkedUnreferencedRecord_excluded() throws IOException {
        // 북마크된 레코드는 어디에도 참조되지 않아도 삭제 후보에서 제외(M17-D2).
        Media bookmarked = insertBookmarkedMediaWithFiles("bm/keep.webp", "bm/keep-t.webp", "d1".repeat(32));
        Media unused = insertMediaWithFiles("bm/unused.webp", "bm/unused-t.webp", "d2".repeat(32));

        superAdmin().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                // 북마크 보존 → 미참조는 unused 1건만.
                .jsonPath("$.unreferencedRecords").isEqualTo(1)
                .jsonPath("$.sampleRecords[0].id").isEqualTo(unused.getId().intValue());

        assertThat(mediaRepository.findById(bookmarked.getId()).block()).isNotNull();
    }

    @Test
    void realDelete_bookmarkedUnreferencedRecord_preserved() throws IOException {
        // 실삭제 경로에서도 북마크 레코드·파일은 보존(M17-D2). 디스크 orphan 스캔도 같은 파일을 안 지움.
        Media bookmarked = insertBookmarkedMediaWithFiles("bm/r-keep.webp", "bm/r-keep-t.webp", "e1".repeat(32));
        Media unused = insertMediaWithFiles("bm/r-unused.webp", "bm/r-unused-t.webp", "e2".repeat(32));

        superAdmin().post().uri("/api/admin/media/gc?dryRun=false")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.deletedRecords").isEqualTo(1);

        // 북마크 레코드·파일 보존, unused 삭제.
        assertThat(mediaRepository.findById(bookmarked.getId()).block()).isNotNull();
        assertThat(Files.exists(uploadDir.resolve("bm/r-keep.webp"))).isTrue();
        assertThat(Files.exists(uploadDir.resolve("bm/r-keep-t.webp"))).isTrue();
        assertThat(mediaRepository.findById(unused.getId()).block()).isNull();
    }

    /** 북마크된 media 레코드 + 디스크 파일 생성 (M17-D2 검증용). */
    private Media insertBookmarkedMediaWithFiles(String baseKey, String thumbKey, String hash) throws IOException {
        Media m = insertMediaWithFiles(baseKey, thumbKey, hash);
        db.sql("UPDATE media SET bookmarked = true WHERE id = :id")
                .bind("id", m.getId()).fetch().rowsUpdated().block();
        m.setBookmarked(true);
        return m;
    }

    // ── 인가: SUPER_ADMIN 전용 ──

    @Test
    void editor_forbidden() {
        editor().post().uri("/api/admin/media/gc?dryRun=true")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isForbidden();
    }
}
