package com.wowinfo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;

/**
 * 런타임 데이터 접근은 R2DBC, 마이그레이션만 Flyway(JDBC).
 * 앱 레벨 JDBC DataSource 자동설정은 비활성화한다 — Flyway 가 spring.flyway.url 로
 * 자체 단기 DataSource 를 만들어 마이그레이션하고, 앱은 R2DBC 만 사용한다(data-model §9).
 */
@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)
public class WowinfoApplication {

    public static void main(String[] args) {
        SpringApplication.run(WowinfoApplication.class, args);
    }

}
