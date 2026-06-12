package com.wowinfo.repository;

import com.wowinfo.domain.Category;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

/** category 리포지토리 (data-model §4.1). 정렬은 ORDER BY sort_order, id. */
public interface CategoryRepository extends ReactiveCrudRepository<Category, Long> {

    Mono<Category> findBySlug(String slug);
}
