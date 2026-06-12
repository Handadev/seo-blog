package com.wowinfo.repository;

import com.wowinfo.domain.AdminUser;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

/** admin_user 리포지토리 (data-model §4.2). */
public interface AdminUserRepository extends ReactiveCrudRepository<AdminUser, Long> {

    Mono<AdminUser> findByUsername(String username);
}
