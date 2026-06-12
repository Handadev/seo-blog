package com.wowinfo.repository;

import com.wowinfo.domain.Tag;
import com.wowinfo.domain.projection.TagPopularity;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** tag 리포지토리 (data-model §4.5). 인기 태그 집계는 §4.9(X-17). */
public interface TagRepository extends ReactiveCrudRepository<Tag, Long> {

    Mono<Tag> findBySlug(String slug);

    Mono<Tag> findByName(String name);

    /**
     * 인기 태그 — PUBLISHED 발행글 연결 수 DESC, 동수는 name 가나다 (api-spec §4.9).
     * <p>
     * 예약 발행은 {@code status=DRAFT} 유지(D-6)라 가시성 판정은 {@code status='PUBLISHED'} 만으로 충분.
     * {@code HAVING COUNT > 0} 으로 발행글 0건 태그를 제외(thin 태그 차단).
     */
    @Query("""
            SELECT t.id, t.slug, t.name, COUNT(p.id) AS post_count
            FROM tag t
            JOIN post_tag pt ON pt.tag_id = t.id
            JOIN post p ON p.id = pt.post_id AND p.status = 'PUBLISHED'
            GROUP BY t.id, t.slug, t.name
            HAVING COUNT(p.id) > 0
            ORDER BY post_count DESC, t.name ASC
            LIMIT :limit
            """)
    Flux<TagPopularity> findPopular(@Param("limit") int limit);

    /**
     * 태그 가나다순 — 동일 가시성·제외 규칙, 정렬만 name ASC (api-spec §4.9, sort=name).
     */
    @Query("""
            SELECT t.id, t.slug, t.name, COUNT(p.id) AS post_count
            FROM tag t
            JOIN post_tag pt ON pt.tag_id = t.id
            JOIN post p ON p.id = pt.post_id AND p.status = 'PUBLISHED'
            GROUP BY t.id, t.slug, t.name
            HAVING COUNT(p.id) > 0
            ORDER BY t.name ASC
            LIMIT :limit
            """)
    Flux<TagPopularity> findByNameOrder(@Param("limit") int limit);
}
