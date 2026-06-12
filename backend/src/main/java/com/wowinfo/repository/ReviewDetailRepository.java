package com.wowinfo.repository;

import com.wowinfo.domain.ReviewDetail;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

/**
 * review_detail 리포지토리 — 공유 PK(1:1) (data-model §4.4, 부록 E).
 * <p>
 * post_id 가 PK=FK 이므로 자동 연관이 없다. 신규 저장 시에는 {@link ReviewDetail#asNew()} 로
 * isNew=true 를 세팅해 INSERT 를 유도한다(Persistable). 조회/삭제는 post_id(=id)로 한다.
 */
public interface ReviewDetailRepository extends ReactiveCrudRepository<ReviewDetail, Long> {

    Mono<ReviewDetail> findByPostId(Long postId);

    Mono<Void> deleteByPostId(Long postId);
}
