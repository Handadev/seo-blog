package com.wowinfo;

import org.springframework.boot.test.context.SpringBootTest;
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
 */
@SpringBootTest
@ActiveProfiles("test")
public abstract class AbstractIntegrationTest {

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
