package com.wowinfo.repository;

import com.wowinfo.domain.Category;
import com.wowinfo.domain.projection.IdCount;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** category 리포지토리 (data-model §4.1). 정렬은 ORDER BY sort_order, id. */
public interface CategoryRepository extends ReactiveCrudRepository<Category, Long> {

    Mono<Category> findBySlug(String slug);

    /**
     * 전체 카테고리 — sort_order, id 정렬 (api-spec §4.5).
     * theme catColors 조립(§4.8, X-2)에도 재사용 — {@code {slug: color}} 맵의 소스.
     */
    Flux<Category> findAllByOrderBySortOrderAscIdAsc();

    /**
     * 발행된 리뷰(type=REVIEW AND status=PUBLISHED)가 1건 이상 있는 카테고리만 — sort_order, id 정렬 (M22).
     * 리뷰 허브 탭을 데이터 기반으로 구성하기 위한 조회. 리뷰=글 유형(REVIEW)이지 카테고리가 아니므로(X-32)
     * 스키마 변경 없이 post 의 DISTINCT category_id 로 좁힌다. 발행 리뷰가 없으면 빈 결과.
     */
    @Query("""
            SELECT c.* FROM category c
            WHERE c.id IN (
                SELECT DISTINCT p.category_id FROM post p
                WHERE p.type = 'REVIEW' AND p.status = 'PUBLISHED'
            )
            ORDER BY c.sort_order ASC, c.id ASC
            """)
    Flux<Category> findCategoriesWithPublishedReviews();

    // ── 관리 API(T7.1, worker-taxonomy 소유) 커스텀 메서드 ──

    /** slug 중복 검사(생성 시) — 409 판정용. */
    Mono<Boolean> existsBySlug(String slug);

    /** slug 중복 검사(수정 시 자기 제외) — 409 판정용. */
    @Query("SELECT COUNT(*) > 0 FROM category WHERE slug = :slug AND id <> :id")
    Mono<Boolean> existsBySlugExcludingId(@Param("slug") String slug, @Param("id") Long id);

    /** 카테고리에 매달린 글 수 — 0보다 크면 삭제 RESTRICT(409). */
    @Query("SELECT COUNT(*) FROM post WHERE category_id = :categoryId")
    Mono<Long> countPostsByCategoryId(@Param("categoryId") Long categoryId);

    /**
     * 카테고리별 글 수 일괄 집계(screen-spec §5.7 "글 수") — 단일 GROUP BY 로 N+1 회피.
     * 상태 무관 전체 글(관리자는 임시저장·예약 포함 전부를 관리). 글 0건 카테고리는 행이 없으므로
     * 서비스가 Map 으로 접고 미존재 키는 0 으로 본다.
     */
    @Query("SELECT category_id AS id, COUNT(*) AS count FROM post GROUP BY category_id")
    Flux<IdCount> countPostsGroupedByCategory();

    /**
     * 원자적 재정렬(Q-API-6) — 단일 행 sort_order 갱신. 호출측이 배열 순서대로 idx 를 부여하고
     * 단일 트랜잭션(TransactionalOperator)으로 묶어 일괄 갱신한다.
     */
    @Modifying
    @Query("UPDATE category SET sort_order = :sortOrder WHERE id = :id")
    Mono<Long> updateSortOrder(@Param("id") Long id, @Param("sortOrder") int sortOrder);
}
