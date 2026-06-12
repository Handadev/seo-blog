package com.wowinfo;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * 컨텍스트 로드 스모크 테스트.
 * <p>
 * R2DBC + Flyway(JDBC) 가 부팅 시 DB에 연결하므로, 이 테스트는 Postgres 가 떠 있어야 통과한다.
 * (로컬: `docker compose up -d postgres` 후 실행)
 * M1(T1.4)에서 Testcontainers 기반 통합 테스트로 DB 의존을 격리한다.
 */
@SpringBootTest
class WowinfoApplicationTests {

    @Test
    void contextLoads() {
    }

}
