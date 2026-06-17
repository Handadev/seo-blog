package com.wowinfo.repository;

import com.wowinfo.domain.FooterGroup;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** footer_group 리포지토리 (M20.3). 목록은 sort_order, id 정렬. */
public interface FooterGroupRepository extends ReactiveCrudRepository<FooterGroup, Long> {

    /** sort_order, id 정렬 — 관리·공개 푸터 조립의 그룹 순서. */
    Flux<FooterGroup> findAllByOrderBySortOrderAscIdAsc();

    /**
     * 원자적 재정렬(카테고리 패턴 재사용) — 단일 행 sort_order 갱신. 호출측이 배열 순서대로 idx 를 부여하고
     * 단일 트랜잭션으로 묶는다.
     */
    @Modifying
    @Query("UPDATE footer_group SET sort_order = :sortOrder WHERE id = :id")
    Mono<Long> updateSortOrder(@Param("id") Long id, @Param("sortOrder") int sortOrder);
}
