package com.wowinfo.repository;

import com.wowinfo.domain.Category;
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
}
