package com.wowinfo.repository;

import com.wowinfo.domain.Post;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

/**
 * post 리포지토리 (data-model §4.3).
 * <p>
 * updated_at 앱 레벨 갱신은 {@link PostRepositoryCustom#saveTouching(Post)} 사용(부록 C.2 (a)안).
 * 기본 {@code save} 는 엔티티의 updatedAt 을 그대로 쓴다.
 */
public interface PostRepository extends ReactiveCrudRepository<Post, Long>, PostRepositoryCustom {

    Mono<Post> findBySlug(String slug);
}
