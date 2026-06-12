package com.wowinfo.repository;

import com.wowinfo.domain.Tag;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

/** tag 리포지토리 (data-model §4.5). */
public interface TagRepository extends ReactiveCrudRepository<Tag, Long> {

    Mono<Tag> findBySlug(String slug);

    Mono<Tag> findByName(String name);
}
