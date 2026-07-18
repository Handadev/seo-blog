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
 * 관리자 글 API 통합테스트 (T6.9·T6.10·T6.14, api-spec §5.1·§7.3·§4.11) — Testcontainers PostgreSQL.
 * <p>
 * 인증은 {@code spring-security-test} 의 {@code mockAuthentication} 으로 SecurityContext 에 실제
 * {@link AuthPrincipal}(시드 운영자 id=1, EDITOR) + {@code ROLE_EDITOR} 를 직접 주입한다 — worker-auth 의
 * {@code CurrentAdmin.requireId()} 가 principal 을 AuthPrincipal 로 기대하므로 {@code mockUser} 대신 사용.
 * 상태변경 요청은 CSRF double-submit 필터를 통과하도록 {@code csrf_token} 쿠키==헤더를 동일 값으로 동반한다.
 */
class AdminPostIntegrationTest extends AbstractIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    @Autowired
    ApplicationContext context;

    @Autowired
    DatabaseClient db;

    WebTestClient client;
    long carId;

    @BeforeEach
    void setup() {
        client = WebTestClient.bindToApplicationContext(context)
                .apply(springSecurity())
                .configureClient()
                .build();
        carId = db.sql("SELECT id FROM category WHERE slug = 'car'")
                .map(row -> row.get("id", Long.class)).one().block();
    }

    /** EDITOR 인증(AuthPrincipal id=1) 컨텍스트를 주입한 클라이언트. CSRF 토큰은 호출부에서 동반. */
    private WebTestClient editor() {
        AuthPrincipal principal = new AuthPrincipal(1L, "운영자", AdminRole.EDITOR);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_EDITOR")));
        return client.mutateWith(mockAuthentication(auth));
    }

    // ─────────────────────────── T6.9 상태전이: 생성→발행→수정→취소→삭제 ───────────────────────────

    @Test
    void lifecycle_createPublishUpdateUnpublishDelete() {
        // 1) 생성(DRAFT) — slug 자동생성.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "title", "아이오닉 9 공개",
                        "body", "<p>본문 내용입니다. 충분히 길게 작성합니다.</p>"))
                .exchange()
                .expectStatus().isCreated()
                .expectHeader().valueMatches("Location", "/api/admin/posts/\\d+")
                .expectBody()
                .jsonPath("$.status").isEqualTo("DRAFT")
                .jsonPath("$.slug").isEqualTo("아이오닉-9-공개")
                // DRAFT 라도 작성자 robotsIndex 의도값(기본 true)을 보존한다(team-fix — noindex 강제는 서빙 경로 책임).
                .jsonPath("$.robotsIndex").isEqualTo(true)
                .jsonPath("$.readMinutes").isNumber();
        long id = idFromCreated();

        // 2) 발행(PUBLISHED) — published_at 자동 채움.
        editor().put().uri("/api/admin/posts/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "title", "아이오닉 9 공개", "body", "<p>본문</p>", "robotsIndex", true))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("PUBLISHED")
                .jsonPath("$.publishedAt").isNotEmpty()
                .jsonPath("$.robotsIndex").isEqualTo(true);

        // 3) 수정(제목 변경) — 200.
        editor().put().uri("/api/admin/posts/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "slug", "아이오닉-9-공개", "title", "아이오닉 9 정식 공개", "body", "<p>수정</p>"))
                .exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.title").isEqualTo("아이오닉 9 정식 공개");

        // 4) 발행 취소(PUBLISHED→DRAFT).
        editor().put().uri("/api/admin/posts/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "DRAFT",
                        "slug", "아이오닉-9-공개", "title", "아이오닉 9 정식 공개", "body", "<p>수정</p>"))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("DRAFT")
                // 발행 취소(PUBLISHED→DRAFT)여도 robotsIndex 저장값은 작성자 의도(기본 true) 유지 — 공개 제외는 status 로 처리.
                .jsonPath("$.robotsIndex").isEqualTo(true);

        // 5) 삭제 — 204.
        editor().delete().uri("/api/admin/posts/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange()
                .expectStatus().isNoContent();

        // 삭제 확인 — 404.
        editor().get().uri("/api/admin/posts/{id}", id)
                .exchange().expectStatus().isNotFound();
    }

    /**
     * [team-fix 회귀] 예약 발행 글(DRAFT + 미래 published_at)이 robots_index=true 로 저장돼야 한다.
     * <p>
     * 직전 버그: DRAFT 강제 noindex 로 robots_index=false 저장 → 스케줄러가 status 만 PUBLISHED 로
     * 바꾸고 복원하지 않아 예약 발행 글이 영구 noindex 로 공개됨. 작성자 의도(기본 true)를 보존해야 한다.
     */
    @Test
    void scheduledPost_persistsIndexableRobots_notForcedNoindex() {
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "DRAFT",
                        "slug", "예약-인덱스", "title", "예약 발행 글",
                        "body", "<p>예약</p>", "publishedAt", "2099-01-01T00:00:00Z"))
                .exchange().expectStatus().isCreated()
                // 응답 단계에서 이미 robotsIndex=true 보존(DRAFT 강제 false 폐기).
                .expectBody().jsonPath("$.robotsIndex").isEqualTo(true);

        // DB 컬럼도 true — 스케줄러가 status 만 PUBLISHED 로 바꿔도 indexable.
        Boolean robots = db.sql("SELECT robots_index FROM post WHERE slug = '예약-인덱스'")
                .map(row -> row.get("robots_index", Boolean.class)).one().block();
        org.assertj.core.api.Assertions.assertThat(robots).isTrue();

        // 명시적으로 robotsIndex=false 를 보낸 DRAFT 는 그 의도도 보존(강제 override 없음).
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "DRAFT",
                        "slug", "노인덱스-초안", "title", "노인덱스 초안",
                        "body", "<p>x</p>", "robotsIndex", false))
                .exchange().expectStatus().isCreated()
                .expectBody().jsonPath("$.robotsIndex").isEqualTo(false);
    }

    private long idFromCreated() {
        return db.sql("SELECT id FROM post WHERE slug = '아이오닉-9-공개'")
                .map(row -> row.get("id", Long.class)).one().block();
    }

    // ─────────────────────────── M19.8 글별 작성자명 override ───────────────────────────

    @Test
    void authorNameOverride_savedAndReturnedOnAdminAndPublic() {
        // 작성자명 override 를 담아 발행 — 관리 응답과 공개 상세 둘 다 동일 키(authorName)로 노출.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "slug", "필명-글", "title", "필명 글",
                        "body", "<p>본문</p>", "authorName", "  김기자  "))
                .exchange()
                .expectStatus().isCreated()
                // trim 후 저장값이 관리 응답에 그대로(프리필용).
                .expectBody().jsonPath("$.authorName").isEqualTo("김기자");

        // 공개 상세에도 동일 키로 노출. author 객체(displayName 등)는 별개로 유지.
        client.get().uri("/api/posts/필명-글")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.authorName").isEqualTo("김기자")
                .jsonPath("$.author.displayName").isNotEmpty();
    }

    @Test
    void authorNameOverride_blankNormalizesToNull() {
        // 공백만 입력하면 override 없음(null) — author_id 노출로 폴백.
        java.util.Map<String, Object> body = new java.util.HashMap<>();
        body.put("type", "ARTICLE");
        body.put("categoryId", carId);
        body.put("title", "공백 필명");
        body.put("slug", "공백-필명");
        body.put("body", "<p>x</p>");
        body.put("authorName", "   ");
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(body)
                .exchange()
                .expectStatus().isCreated()
                .expectBody().jsonPath("$.authorName").doesNotExist();
    }

    @Test
    void authorNameOverride_tooLongRejected() {
        // 60자 초과는 422(공개 노출 길이 가드·DB VARCHAR(60) 정합).
        String tooLong = "가".repeat(61);
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "title", "롱 필명",
                        "slug", "롱-필명", "body", "<p>x</p>", "authorName", tooLong))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    @Test
    void authorNameOverride_stripsControlChars() {
        // 제어문자(개행 등)는 제거 후 저장 — 공개 노출 텍스트 위생.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "slug", "제어-필명", "title", "제어 필명",
                        "body", "<p>x</p>", "authorName", "김\n기\t자"))
                .exchange()
                .expectStatus().isCreated()
                .expectBody().jsonPath("$.authorName").isEqualTo("김기자");
    }

    // ─────────────────────────── M21.3 커버 포커스 지점 ───────────────────────────

    @Test
    void coverFocus_savedAndReturnedOnAdminAndPublic() {
        // 포커스 좌표를 담아 발행 — 관리 응답·공개 상세 모두 동일 키(coverFocusX/coverFocusY)로 노출.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "slug", "포커스-글", "title", "포커스 글",
                        "body", "<p>본문</p>", "coverImage", "/uploads/a.webp",
                        "coverFocusX", 30, "coverFocusY", 70))
                .exchange()
                .expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.coverFocusX").isEqualTo(30)
                .jsonPath("$.coverFocusY").isEqualTo(70);

        client.get().uri("/api/posts/포커스-글")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.coverFocusX").isEqualTo(30)
                .jsonPath("$.coverFocusY").isEqualTo(70);
    }

    @Test
    void coverFocus_nullDefaultsAbsent() {
        // 좌표 미지정 — NULL 저장(프론트가 50/50 적용). 응답에 값 없음.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "title", "포커스 없음",
                        "slug", "포커스-없음", "body", "<p>x</p>"))
                .exchange()
                .expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.coverFocusX").doesNotExist()
                .jsonPath("$.coverFocusY").doesNotExist();
    }

    @Test
    void coverFocus_outOfRangeRejected() {
        // 0~100 밖은 422.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "title", "범위밖",
                        "slug", "범위밖", "body", "<p>x</p>", "coverFocusX", 150))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");

        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "title", "음수",
                        "slug", "음수", "body", "<p>x</p>", "coverFocusY", -1))
                .exchange()
                .expectStatus().isEqualTo(422);
    }

    // ─────────────────────────── T6.9 slug 변경 301 데이터 ───────────────────────────

    @Test
    void slugChangeOnPublished_createsRedirectRow() {
        // PUBLISHED 글 생성.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "slug", "옛-슬러그", "title", "글", "body", "<p>x</p>"))
                .exchange().expectStatus().isCreated();
        long id = db.sql("SELECT id FROM post WHERE slug = '옛-슬러그'")
                .map(row -> row.get("id", Long.class)).one().block();

        // slug 변경.
        editor().put().uri("/api/admin/posts/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "slug", "새-슬러그", "title", "글", "body", "<p>x</p>"))
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.slug").isEqualTo("새-슬러그");

        // post_redirect 1행(old_slug=옛-슬러그 → 현재 글).
        Long redirectPostId = db.sql("SELECT post_id FROM post_redirect WHERE old_slug = '옛-슬러그'")
                .map(row -> row.get("post_id", Long.class)).one().block();
        org.assertj.core.api.Assertions.assertThat(redirectPostId).isEqualTo(id);
    }

    // ─────────────────────────── T6.9 REVIEW↔ARTICLE review_detail 정합 ───────────────────────────

    @Test
    void reviewCreate_thenSwitchToArticle_deletesReviewDetail() {
        // REVIEW 생성 — review_detail 행 존재.
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "REVIEW", "categoryId", carId, "title", "모델Y 시승기",
                        "body", "<p>리뷰</p>",
                        "review", Map.of("overallScore", 4.5, "subjectName", "모델 Y",
                                "pros", java.util.List.of("조용함"), "cons", java.util.List.of("계기판"))))
                .exchange().expectStatus().isCreated()
                .expectBody().jsonPath("$.review.overallScore").isEqualTo(4.5);
        long id = db.sql("SELECT id FROM post WHERE slug = '모델y-시승기'")
                .map(row -> row.get("id", Long.class)).one().block();
        Long rdCount = db.sql("SELECT count(*) FROM review_detail WHERE post_id = :id").bind("id", id)
                .map(row -> row.get(0, Long.class)).one().block();
        org.assertj.core.api.Assertions.assertThat(rdCount).isEqualTo(1L);

        // REVIEW→ARTICLE 전환 — review_detail 삭제(X-33).
        editor().put().uri("/api/admin/posts/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "slug", "모델y-시승기",
                        "title", "모델Y 시승기", "body", "<p>기사로 전환</p>"))
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.review").doesNotExist();
        Long after = db.sql("SELECT count(*) FROM review_detail WHERE post_id = :id").bind("id", id)
                .map(row -> row.get(0, Long.class)).one().block();
        org.assertj.core.api.Assertions.assertThat(after).isZero();
    }

    @Test
    void reviewWithoutReviewBody_returns422() {
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "REVIEW", "categoryId", carId, "title", "리뷰 누락", "body", "<p>x</p>"))
                .exchange()
                .expectStatus().isEqualTo(422)
                .expectBody().jsonPath("$.error.code").isEqualTo("VALIDATION_FAILED");
    }

    // ─────────────────────────── T6.9 본문 살균(권위 게이트) ───────────────────────────

    @Test
    void bodyIsSanitizedOnSave() {
        editor().post().uri("/api/admin/posts")
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "title", "살균 글",
                        "body", "<p>정상</p><script>alert(1)</script>"))
                .exchange().expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.body").value(b -> org.assertj.core.api.Assertions.assertThat((String) b)
                        .doesNotContain("script").contains("정상"));
    }

    // ─────────────────────────── T6.10 관리자 조회·보조 API ───────────────────────────

    @Test
    void adminList_includesDraftAndScheduled_withFilters() {
        seedPosts();

        // ALL — 전체 4건(발행2·임시1·예약1).
        editor().get().uri("/api/admin/posts?status=ALL&sort=latest")
                .exchange().expectStatus().isOk()
                .expectHeader().value("Cache-Control", v -> org.assertj.core.api.Assertions
                        .assertThat(v).contains("no-store"))
                .expectBody().jsonPath("$.totalElements").isEqualTo(4);

        // SCHEDULED 파생 필터 — 예약 1건.
        editor().get().uri("/api/admin/posts?status=SCHEDULED")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].scheduled").isEqualTo(true);

        // DRAFT 필터 — 임시1 + 예약1 = 2건.
        editor().get().uri("/api/admin/posts?status=DRAFT")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(2);

        // q 제목검색.
        editor().get().uri("/api/admin/posts?q=발행글A")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1);
    }

    @Test
    void adminList_sortByPublished_ordersByPublishedAtDescNullsLast() {
        seedPosts();

        // sort=published → published_at DESC NULLS LAST: 예약글D(2099) → 발행글A(6/10) → 발행글B(6/9) → 임시글C(null).
        editor().get().uri("/api/admin/posts?status=ALL&sort=published")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.content[0].slug").isEqualTo("예약글D")
                .jsonPath("$.content[1].slug").isEqualTo("발행글A")
                .jsonPath("$.content[2].slug").isEqualTo("발행글B")
                .jsonPath("$.content[3].slug").isEqualTo("임시글C");
    }

    @Test
    void adminList_rejectsUnknownSort() {
        editor().get().uri("/api/admin/posts?status=ALL&sort=bogus")
                .exchange().expectStatus().isEqualTo(422);
    }

    @Test
    void adminGetById_returnsDraft() {
        long id = insertPost("임시글", "ARTICLE", "DRAFT", null);
        editor().get().uri("/api/admin/posts/{id}", id)
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("DRAFT")
                .jsonPath("$.slug").isEqualTo("임시글");
    }

    @Test
    void slugCheck_availableAndTaken() {
        insertPost("기존글", "ARTICLE", "PUBLISHED", "2026-06-10T00:00:00Z");

        editor().get().uri("/api/admin/posts/slug-check?slug=새로운글")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.available").isEqualTo(true);

        editor().get().uri("/api/admin/posts/slug-check?slug=기존글")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.available").isEqualTo(false)
                .jsonPath("$.suggestion").isEqualTo("기존글-2");
    }

    @Test
    void slugCheck_excludeIdExcludesSelf() {
        // 임시저장 등으로 이미 저장된 글이 자신의 slug 를 그대로 두고 재검사하면,
        // excludeId 로 자신을 제외해 "사용 가능"이 나와야 한다(자기 자신 오탐 방지).
        long id = insertPost("내글", "ARTICLE", "DRAFT", null);

        // excludeId 없으면(자신 포함) 충돌로 잡힌다.
        editor().get().uri("/api/admin/posts/slug-check?slug=내글")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.available").isEqualTo(false);

        // excludeId=자신 이면 충돌에서 빠져 사용 가능.
        editor().get().uri("/api/admin/posts/slug-check?slug=내글&excludeId=" + id)
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.available").isEqualTo(true);
    }

    @Test
    void dashboardStats_returnsFourCumulativeValues() {
        insertPost("발행1", "ARTICLE", "PUBLISHED", "2026-06-10T00:00:00Z");
        insertPost("임시1", "ARTICLE", "DRAFT", null);

        editor().get().uri("/api/admin/dashboard/stats")
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.posts").isEqualTo(2)
                .jsonPath("$.published").isEqualTo(1)
                .jsonPath("$.drafts").isEqualTo(1)
                .jsonPath("$.totalViews").isNumber();
    }

    @Test
    void update_publishedPost_preservesOriginalPublishedAt() {
        // 이미 발행된 글을 수정(발행일 미전송)하면 최초 발행 시각이 보존돼야 한다.
        // 회귀: published_at 이 수정 시각(now)으로 덮어써져 공개 화면 상대시간이 "방금 전"으로
        // 잘못 갱신되던 버그 방지.
        long id = insertPost("발행보존글", "ARTICLE", "PUBLISHED", "2026-06-10T00:00:00Z");

        editor().put().uri("/api/admin/posts/{id}", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .bodyValue(Map.of(
                        "type", "ARTICLE", "categoryId", carId, "status", "PUBLISHED",
                        "slug", "발행보존글", "title", "발행보존글 수정", "body", "<p>수정</p>"))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.title").isEqualTo("발행보존글 수정")
                .jsonPath("$.publishedAt").value(v -> org.assertj.core.api.Assertions
                        .assertThat((String) v).startsWith("2026-06-10"));
    }

    // ─────────────────────────── T6.14 프리뷰 토큰 ───────────────────────────

    @Test
    void previewTokenIssueAndView() {
        long id = insertPost("초안글", "ARTICLE", "DRAFT", null);

        // 발급 — token 문자열 추출.
        @SuppressWarnings("unchecked")
        Map<String, Object> issued = editor().post().uri("/api/admin/posts/{id}/preview-token", id)
                .cookie("csrf_token", CSRF).header("X-CSRF-Token", CSRF)
                .exchange().expectStatus().isOk()
                .expectBody(Map.class)
                .returnResult().getResponseBody();
        String token = (String) issued.get("token");
        org.assertj.core.api.Assertions.assertThat(token).isNotBlank();
        org.assertj.core.api.Assertions.assertThat(issued.get("expiresAt")).isNotNull();

        // 발급된 토큰으로 무인증 프리뷰 조회 — DRAFT 인데도 200, robotsIndex=false 강제.
        client.get().uri("/api/posts/preview/{token}", token)
                .exchange().expectStatus().isOk()
                .expectHeader().value("Cache-Control", v -> org.assertj.core.api.Assertions
                        .assertThat(v).contains("no-store"))
                .expectBody()
                .jsonPath("$.status").isEqualTo("DRAFT")
                .jsonPath("$.robotsIndex").isEqualTo(false);
    }

    @Test
    void previewWithInvalidToken_returns401() {
        client.get().uri("/api/posts/preview/{token}", "invalid-token-value")
                .exchange().expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.error.code").isEqualTo("UNAUTHENTICATED");
    }

    // ─────────────────────────── 시드 헬퍼 ───────────────────────────

    private void seedPosts() {
        insertPost("발행글A", "ARTICLE", "PUBLISHED", "2026-06-10T00:00:00Z");
        insertPost("발행글B", "REVIEW", "PUBLISHED", "2026-06-09T00:00:00Z");
        insertPost("임시글C", "ARTICLE", "DRAFT", null);
        insertPost("예약글D", "ARTICLE", "DRAFT", "2099-01-01T00:00:00Z"); // 미래=예약
    }

    private long insertPost(String slug, String type, String status, String publishedAt) {
        var spec = db.sql("""
                        INSERT INTO post (slug, type, category_id, status, layout, title, body,
                                          author_id, view_count, read_minutes, published_at, robots_index,
                                          created_at, updated_at)
                        VALUES (:slug, :type, :cat, :status, 'STANDARD', :title, '<p>본문</p>',
                                1, 0, 1, CAST(:pub AS timestamptz), true, now(), now())
                        RETURNING id
                        """)
                .bind("slug", slug).bind("type", type).bind("cat", carId)
                .bind("status", status).bind("title", slug);
        spec = (publishedAt == null) ? spec.bindNull("pub", String.class) : spec.bind("pub", publishedAt);
        return spec.map(row -> row.get("id", Long.class)).one().block();
    }
}
