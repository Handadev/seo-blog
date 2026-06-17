package com.wowinfo.repository;

import com.wowinfo.domain.Page;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** page 리포지토리 (M20.3). 목록은 sort_order, id 정렬. */
public interface PageRepository extends ReactiveCrudRepository<Page, Long> {

    /** slug 단건 — 공개 GET /api/pages/{slug} 용(published 필터는 서비스). */
    Mono<Page> findBySlug(String slug);

    /** slug 중복 검사(생성 시) — 409 판정용. */
    Mono<Boolean> existsBySlug(String slug);

    /** slug 중복 검사(수정 시 자기 제외) — 409 판정용. */
    Mono<Boolean> existsBySlugAndIdNot(String slug, Long id);

    /** 관리 목록 — sort_order, id 정렬(상태 무관 전체). */
    Flux<Page> findAllByOrderBySortOrderAscIdAsc();
}
