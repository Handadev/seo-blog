package com.wowinfo.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.converter.JsonbConverters;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.enums.PostLayout;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.data.convert.ReadingConverter;
import org.springframework.data.convert.WritingConverter;
import io.r2dbc.spi.ConnectionFactory;
import org.springframework.data.r2dbc.convert.R2dbcCustomConversions;
import org.springframework.data.r2dbc.dialect.DialectResolver;
import org.springframework.data.r2dbc.dialect.R2dbcDialect;
import org.springframework.r2dbc.connection.R2dbcTransactionManager;
import org.springframework.transaction.ReactiveTransactionManager;
import org.springframework.transaction.reactive.TransactionalOperator;

import java.util.ArrayList;
import java.util.List;

/**
 * R2DBC 커스텀 변환 등록 (data-model 부록 E).
 * <p>
 * Spring Boot R2DBC 자동설정은 {@link R2dbcCustomConversions} 빈이 있으면 backoff 한다. 여기서는
 * 자동설정이 제공하는 {@link R2dbcDialect} 의 store conversions 를 보존한 채 우리 컨버터를 더한다
 * ({@code AbstractR2dbcConfiguration} 확장은 ConnectionFactory 자동설정을 덮어쓰므로 피한다).
 * <p>
 * 등록 대상:
 * <ul>
 *   <li>JSONB ↔ POJO 카리어: {@link JsonbConverters}</li>
 *   <li>enum ↔ String: post.type/status/layout, admin_user.role (DB 는 VARCHAR+CHECK)</li>
 * </ul>
 */
@Configuration
public class R2dbcConfig {

    @Bean
    public ObjectMapper r2dbcObjectMapper() {
        // 기본 매퍼면 충분 — record + 표준 타입만 직렬화. (Jackson 이 record 를 기본 지원)
        return new ObjectMapper();
    }

    /**
     * 조회수 배치 플러시({@code incrementViewCounts})의 행별 UPDATE 묶음을 단일 reactive 트랜잭션으로
     * 원자화하기 위한 트랜잭션 매니저. R2DBC 는 트랜잭션 경계가 없으면 statement 마다 auto-commit 하므로,
     * 중간 행 실패 시 앞선 행이 이미 커밋돼 다음 주기에 재반영(이중카운트)되는 것을 막는다(H-1).
     */
    @Bean
    @ConditionalOnMissingBean
    public ReactiveTransactionManager r2dbcTransactionManager(ConnectionFactory connectionFactory) {
        return new R2dbcTransactionManager(connectionFactory);
    }

    /** {@link #r2dbcTransactionManager} 기반 reactive 트랜잭션 연산자 — 플러시 UPDATE 묶음 래핑용. */
    @Bean
    @ConditionalOnMissingBean
    public TransactionalOperator transactionalOperator(ReactiveTransactionManager r2dbcTransactionManager) {
        return TransactionalOperator.create(r2dbcTransactionManager);
    }

    @Bean
    @ConditionalOnMissingBean
    public R2dbcCustomConversions r2dbcCustomConversions(ConnectionFactory connectionFactory,
                                                         ObjectMapper r2dbcObjectMapper) {
        // 자동설정은 R2dbcDialect 를 빈으로 노출하지 않는다 → ConnectionFactory 로부터 직접 해석.
        R2dbcDialect dialect = DialectResolver.getDialect(connectionFactory);
        List<Object> converters = new ArrayList<>(JsonbConverters.all(r2dbcObjectMapper));
        converters.addAll(enumConverters());
        return R2dbcCustomConversions.of(dialect, converters);
    }

    /** enum ↔ String 양방향 컨버터(컬럼은 VARCHAR+CHECK, 도메인은 enum). */
    private static List<Object> enumConverters() {
        return List.of(
                new PostTypeWriter(), new PostTypeReader(),
                new PostStatusWriter(), new PostStatusReader(),
                new PostLayoutWriter(), new PostLayoutReader(),
                new AdminRoleWriter(), new AdminRoleReader());
    }

    // ── post.type ──
    @WritingConverter
    static final class PostTypeWriter implements Converter<PostType, String> {
        @Override public String convert(PostType s) { return s.name(); }
    }
    @ReadingConverter
    static final class PostTypeReader implements Converter<String, PostType> {
        @Override public PostType convert(String s) { return PostType.valueOf(s); }
    }

    // ── post.status ──
    @WritingConverter
    static final class PostStatusWriter implements Converter<PostStatus, String> {
        @Override public String convert(PostStatus s) { return s.name(); }
    }
    @ReadingConverter
    static final class PostStatusReader implements Converter<String, PostStatus> {
        @Override public PostStatus convert(String s) { return PostStatus.valueOf(s); }
    }

    // ── post.layout ──
    @WritingConverter
    static final class PostLayoutWriter implements Converter<PostLayout, String> {
        @Override public String convert(PostLayout s) { return s.name(); }
    }
    @ReadingConverter
    static final class PostLayoutReader implements Converter<String, PostLayout> {
        @Override public PostLayout convert(String s) { return PostLayout.valueOf(s); }
    }

    // ── admin_user.role ──
    @WritingConverter
    static final class AdminRoleWriter implements Converter<AdminRole, String> {
        @Override public String convert(AdminRole s) { return s.name(); }
    }
    @ReadingConverter
    static final class AdminRoleReader implements Converter<String, AdminRole> {
        @Override public AdminRole convert(String s) { return AdminRole.valueOf(s); }
    }
}
