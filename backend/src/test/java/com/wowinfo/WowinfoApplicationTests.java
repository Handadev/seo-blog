package com.wowinfo;

import org.junit.jupiter.api.Test;

/**
 * 컨텍스트 로드 스모크 테스트.
 * <p>
 * {@link AbstractIntegrationTest} 를 상속해 Testcontainers PostgreSQL 16 으로 DB 의존을 격리한다
 * (M1/T1.4 — 로컬 Postgres 불필요). R2DBC + Flyway(JDBC, db/migration) 부팅이 성공하면 통과.
 */
class WowinfoApplicationTests extends AbstractIntegrationTest {

    @Test
    void contextLoads() {
    }

}
