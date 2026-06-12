package com.wowinfo.repository;

import com.wowinfo.domain.Post;
import reactor.core.publisher.Mono;

/** post 커스텀 영속 — updated_at 앱 레벨 갱신(부록 C.2 (a)안). */
public interface PostRepositoryCustom {

    /**
     * 저장 직전 {@code updatedAt = now()} 를 세팅한 뒤 저장한다.
     * 신규(INSERT)·수정(UPDATE) 공통으로 updated_at 을 현재 시각으로 보증.
     */
    Mono<Post> saveTouching(Post post);
}
