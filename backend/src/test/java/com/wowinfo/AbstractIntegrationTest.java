package com.wowinfo;

import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * 통합테스트 베이스 — Testcontainers PostgreSQL 16.
 * <p>
 * 싱글톤 컨테이너(static, 직접 start)를 여러 테스트 클래스가 공유한다(부팅 비용 절감, JVM 종료 시 ryuk 정리).
 * Flyway 는 JDBC URL 로 db/migration(V1/V2) 만 적용하고(application-test.yaml), 런타임 접근은 R2DBC URL 로 한다.
 * 둘 다 같은 컨테이너를 가리킨다(data-model §9 — 마이그레이션 JDBC / 런타임 R2DBC 공존).
 * <p>
 * <b>상태 격리</b>: 컨테이너를 공유하므로 한 테스트가 삽입한 비-시드 행이 다음 테스트를 오염시킬 수 있다
 * (예: 카테고리 추가 → 시드 3종을 기대하는 테스트가 더 많은 행을 받음). {@link #restoreSeedState()} 가 매
 * 테스트 종료 시 테스트성 데이터를 삭제해 V2 시드 상태(admin_user 1·category 3 car/it/news·site_setting 2)로
 * 복원한다 → 클래스/메서드 실행 순서에 독립적이고 결정적.
 */
@SpringBootTest
@ActiveProfiles("test")
public abstract class AbstractIntegrationTest {

    /** V2 시드 카테고리 slug — 정리 시 보존(그 외 카테고리는 테스트성으로 간주해 삭제). */
    private static final String SEED_CATEGORY_SLUGS = "'car', 'it', 'news'";

    @Autowired
    private DatabaseClient cleanupClient;

    /**
     * 매 테스트 종료 시 시드 상태로 복원. FK 의존 역순(자식 → 부모)으로 삭제한다.
     * admin_user·site_setting 은 테스트가 생성하지 않으므로 손대지 않는다. tag 는 시드에 없어 전부 삭제.
     * category 는 시드 3종(slug) 외만 삭제(post 삭제 후라 RESTRICT FK 위반 없음).
     */
    @AfterEach
    void restoreSeedState() {
        exec("DELETE FROM post_redirect");
        exec("DELETE FROM post_tag");
        exec("DELETE FROM review_detail");
        // M26 통계 롤업. post_source_daily 는 post FK CASCADE 로도 정리되나 의존 역순 명시 삭제로 통일한다.
        // referrer_daily 는 FK 가 없어(사이트 전체 집계, post_id 없음) 명시 삭제가 유일한 정리 경로 —
        // 빠뜨리면 테스트가 남긴 호스트 행이 다음 테스트로 누출된다.
        exec("DELETE FROM post_source_daily");
        exec("DELETE FROM referrer_daily");
        exec("DELETE FROM post");
        exec("DELETE FROM tag");
        // 푸터/페이지(M20.3) — 시드에 없어 전부 삭제. footer_link 는 footer_group CASCADE 로 함께 정리되나
        // 명시 삭제로 의존 역순 보장. layout 은 category 컬럼이라 별도 정리 불필요(category 행 삭제로 흡수).
        exec("DELETE FROM footer_link");
        exec("DELETE FROM footer_group");
        exec("DELETE FROM page");
        exec("DELETE FROM category WHERE slug NOT IN (" + SEED_CATEGORY_SLUGS + ")");
    }

    private void exec(String sql) {
        cleanupClient.sql(sql).fetch().rowsUpdated().block();
    }

    static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
                    .withDatabaseName("wowinfo_test")
                    .withUsername("test")
                    .withPassword("test");

    static {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        // 런타임 R2DBC (host/port/db 를 컨테이너 매핑값으로)
        registry.add("spring.r2dbc.url", () -> String.format(
                "r2dbc:postgresql://%s:%d/%s",
                POSTGRES.getHost(),
                POSTGRES.getMappedPort(PostgreSQLContainer.POSTGRESQL_PORT),
                POSTGRES.getDatabaseName()));
        registry.add("spring.r2dbc.username", POSTGRES::getUsername);
        registry.add("spring.r2dbc.password", POSTGRES::getPassword);

        // Flyway JDBC (마이그레이션 — 같은 컨테이너)
        registry.add("spring.flyway.url", POSTGRES::getJdbcUrl);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
    }
}
