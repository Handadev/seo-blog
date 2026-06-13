package com.wowinfo.repository;

import com.wowinfo.domain.AdminRefreshToken;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.OffsetDateTime;

/** admin_refresh_token 리포지토리 (data-model §4.7). */
public interface AdminRefreshTokenRepository extends ReactiveCrudRepository<AdminRefreshToken, Long> {

    Mono<AdminRefreshToken> findByTokenHash(String tokenHash);

    Flux<AdminRefreshToken> findByAdminUserId(Long adminUserId);

    /** 만료됐거나 폐기된 토큰 정리(스케줄러, security-spec §3.3 — 주기 정리). 반환=삭제 행 수. */
    @Modifying
    @Query("DELETE FROM admin_refresh_token WHERE expires_at < :cutoff OR revoked_at IS NOT NULL")
    Mono<Long> deleteExpiredOrRevoked(@Param("cutoff") OffsetDateTime cutoff);
}
