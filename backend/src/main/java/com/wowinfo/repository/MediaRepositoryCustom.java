package com.wowinfo.repository;

import com.wowinfo.domain.Media;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * media 동적/복합 쿼리 (M13) — dedup 조회·페이징 검색·ref-count 삭제검사.
 */
public interface MediaRepositoryCustom {

    /** dedup(D1b) — (content_hash, format) 으로 기존 레코드 조회. 있으면 재저장 없이 반환. */
    Mono<Media> findByContentHashAndFormat(String contentHash, String format);

    /** 라이브러리 목록 — created_at DESC, q 있으면 original_filename/alt ILIKE 부분일치. */
    Flux<Media> findPage(String q, int size, int offset);

    /** 목록 total — q 동일 조건. */
    Mono<Long> countPage(String q);

    /**
     * ref-count(D5) — 어느 글 본문(post.body)에서든 이 url 이 참조되면 true. LIKE 와일드카드
     * {@code % _ \} 는 이스케이프해 리터럴로 취급(ESCAPE '\').
     */
    Mono<Boolean> isReferencedByAnyPost(String url);
}
