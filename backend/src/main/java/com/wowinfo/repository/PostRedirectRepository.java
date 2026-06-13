package com.wowinfo.repository;

import com.wowinfo.domain.PostRedirect;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

/** post_redirect 리포지토리 (data-model §4.6). 요청 slug 미존재 시 old_slug 폴백 → 301. */
public interface PostRedirectRepository extends ReactiveCrudRepository<PostRedirect, Long> {

    Mono<PostRedirect> findByOldSlug(String oldSlug);

    /**
     * old_slug → 현재 post.slug 조인 해소 (api-spec §4.10, X-6/X-15).
     * <p>
     * {@code post_redirect.post_id} 가 항상 현재 글을 가리키므로 slug 가 여러 번 바뀌었어도
     * 1회 조회로 최신 slug 를 반환한다(체인 해소). 대상 글이 PUBLISHED 가 아니면
     * (DRAFT/예약/삭제) 결과 없음 → 서비스가 404 RESOURCE_NOT_FOUND 로 변환.
     * 예약 발행은 {@code status=DRAFT} 유지(D-6)라 {@code status='PUBLISHED'} 만으로 가시성 판정.
     */
    @Query("""
            SELECT p.slug
            FROM post_redirect r
            JOIN post p ON p.id = r.post_id AND p.status = 'PUBLISHED'
            WHERE r.old_slug = :oldSlug
            """)
    Mono<String> findCurrentSlugByOldSlug(@Param("oldSlug") String oldSlug);
}
