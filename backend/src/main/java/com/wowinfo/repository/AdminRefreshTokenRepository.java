package com.wowinfo.repository;

import com.wowinfo.domain.AdminRefreshToken;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** admin_refresh_token 리포지토리 (data-model §4.7). */
public interface AdminRefreshTokenRepository extends ReactiveCrudRepository<AdminRefreshToken, Long> {

    Mono<AdminRefreshToken> findByTokenHash(String tokenHash);

    Flux<AdminRefreshToken> findByAdminUserId(Long adminUserId);
}
