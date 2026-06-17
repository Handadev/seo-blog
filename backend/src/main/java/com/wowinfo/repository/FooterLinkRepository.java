package com.wowinfo.repository;

import com.wowinfo.domain.FooterLink;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** footer_link 리포지토리 (M20.3). 그룹별 링크는 sort_order, id 정렬. */
public interface FooterLinkRepository extends ReactiveCrudRepository<FooterLink, Long> {

    /** 전체 링크 — group_id, sort_order, id 정렬(공개 푸터 조립용 일괄 조회, N+1 회피). */
    Flux<FooterLink> findAllByOrderByGroupIdAscSortOrderAscIdAsc();

    /** 한 그룹의 링크 — sort_order, id 정렬(관리 편집·reorder 범위). */
    Flux<FooterLink> findByGroupIdOrderBySortOrderAscIdAsc(Long groupId);

    /** 원자적 재정렬 — 한 행 sort_order 갱신(카테고리 패턴 재사용). */
    @Modifying
    @Query("UPDATE footer_link SET sort_order = :sortOrder WHERE id = :id")
    Mono<Long> updateSortOrder(@Param("id") Long id, @Param("sortOrder") int sortOrder);
}
