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

    // ── 관리 API(T7.2, worker-taxonomy 소유) 커스텀 메서드 ──

    /** 태그 목록(병합/관리용) — name 가나다순. */
    Flux<Tag> findAllByOrderByNameAsc();

    /**
     * 주어진 slug 들에 해당하는 태그 조회 — 카테고리 subTags 화이트리스트(X-23)용.
     * 전체 스캔(findAll) 대신 요청 slug 만 조회해 교집합을 만든다.
     */
    Flux<Tag> findBySlugIn(java.util.Collection<String> slugs);

    /**
     * 태그 검색(관리 ?q=) — name ILIKE, name 가나다순.
     * 사용자 입력의 {@code % _ \} 는 서비스에서 escapeLike 한 뒤 {@code ESCAPE '\'} 로 리터럴 취급한다
     * (검색 정확성 — "50%" 같은 검색어 오매칭 방지). 패턴 자체는 호출측이 {@code %...%} 로 감싼다.
     */
    @Query("SELECT id, slug, name FROM tag WHERE name ILIKE :pattern ESCAPE '\\' ORDER BY name ASC")
    Flux<Tag> searchByName(@Param("pattern") String pattern);

    /** name 중복 검사(생성 시) — 409 판정용. */
    Mono<Boolean> existsByName(String name);

    /** name 중복 검사(수정 시 자기 제외) — 409 판정용. */
    @Query("SELECT COUNT(*) > 0 FROM tag WHERE name = :name AND id <> :id")
    Mono<Boolean> existsByNameExcludingId(@Param("name") String name, @Param("id") Long id);

    /** slug 중복 검사(수정 시 자기 제외) — slug 도 UNIQUE 라 충돌 가드. */
    @Query("SELECT COUNT(*) > 0 FROM tag WHERE slug = :slug AND id <> :id")
    Mono<Boolean> existsBySlugExcludingId(@Param("slug") String slug, @Param("id") Long id);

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
