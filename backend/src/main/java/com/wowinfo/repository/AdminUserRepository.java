package com.wowinfo.repository;

import com.wowinfo.domain.AdminUser;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** admin_user 리포지토리 (data-model §4.2). */
public interface AdminUserRepository extends ReactiveCrudRepository<AdminUser, Long> {

    Mono<AdminUser> findByUsername(String username);

    /** 계정 목록 — 생성순(id ASC) 결정적 정렬(api-spec §5.3). */
    Flux<AdminUser> findAllByOrderByIdAsc();

    /** username 존재 여부 — 계정 생성 중복 검사(api-spec §5.3, 409 CONFLICT). */
    Mono<Boolean> existsByUsername(String username);

    /**
     * 해당 계정이 작성자인 글 수 — 하드삭제 가드(api-spec §5.3, author_id FK RESTRICT).
     * <p>
     * 0 이면 삭제 가능, 1 이상이면 409 CONFLICT(비활성화 유도). DRAFT 포함 모든 상태를 센다.
     */
    @Query("SELECT COUNT(*) FROM post WHERE author_id = :authorId")
    Mono<Long> countPostsByAuthor(@Param("authorId") Long authorId);

    /**
     * 대상 계정을 제외한 활성 SUPER_ADMIN 수 — 마지막 SUPER_ADMIN 락아웃 가드(코드리뷰 HIGH).
     * <p>
     * SUPER_ADMIN 의 자기 강등·비활성화·삭제로 시스템에 활성 SUPER_ADMIN 이 0명이 되면 관리 UI 복구가
     * 불가능해진다(DB 직접 수정만 가능). 이 값이 0 이면 해당 작업을 거부한다.
     */
    @Query("""
            SELECT COUNT(*) FROM admin_user
            WHERE role = 'SUPER_ADMIN' AND is_active = true AND id <> :excludeId
            """)
    Mono<Long> countOtherActiveSuperAdmins(@Param("excludeId") Long excludeId);
}
