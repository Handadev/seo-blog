package com.wowinfo.repository;

import com.wowinfo.domain.PostRedirect;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

/** post_redirect 리포지토리 (data-model §4.6). 요청 slug 미존재 시 old_slug 폴백 → 301. */
public interface PostRedirectRepository extends ReactiveCrudRepository<PostRedirect, Long> {

    Mono<PostRedirect> findByOldSlug(String oldSlug);
}
