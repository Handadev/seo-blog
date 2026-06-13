package com.wowinfo.repository;

import com.wowinfo.domain.Post;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.OffsetDateTime;

/**
 * 예약 발행 전용 리포지토리 (T6.13) — {@code post} 테이블의 발행 도래 조회·전환만 담당한다.
 * <p>
 * worker-content 소유의 {@code PostRepository}/{@code PostRepositoryCustom} 를 건드리지 않기 위해 별도
 * 인터페이스로 분리(@Query 직접 정의). 예약 글은 {@code status='DRAFT' AND published_at > now()} 로 표현되고
 * (D-6), 발행 시각이 도래하면 {@code status='PUBLISHED'} 로 전환한다.
 */
public interface ScheduledPublishRepository extends ReactiveCrudRepository<Post, Long> {

    /**
     * 발행 도래한 예약 글 조회 — {@code status='DRAFT' AND published_at IS NOT NULL AND published_at <= :now}.
     * 캐시 무효화에 slug/category 가 필요하므로 엔티티 전체를 가져온다. 단일 인스턴스 전제(미스파이어 복구 포함).
     */
    @Query("""
            SELECT * FROM post
             WHERE status = 'DRAFT'
               AND published_at IS NOT NULL
               AND published_at <= :now
             ORDER BY published_at ASC
            """)
    Flux<Post> findDue(OffsetDateTime now);

    /**
     * 단건 발행 전환 — {@code status='PUBLISHED'} 로 갱신하고 {@code updated_at=now()} 를 함께 찍는다.
     * 조건절에 {@code status='DRAFT'} 를 유지해 동시/중복 전환 시 한 번만 실제 갱신되도록 한다(반환=영향 행 수).
     */
    @Modifying
    @Query("""
            UPDATE post
               SET status = 'PUBLISHED', updated_at = :now
             WHERE id = :id
               AND status = 'DRAFT'
            """)
    Mono<Long> markPublished(Long id, OffsetDateTime now);
}
