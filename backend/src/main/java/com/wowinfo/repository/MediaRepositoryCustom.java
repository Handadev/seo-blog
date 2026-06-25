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

    /**
     * 라이브러리 목록 — created_at DESC, q 있으면 original_filename/alt ILIKE 부분일치.
     * bookmarkedOnly=true 면 bookmarked=true 인 것만(M17-D1).
     */
    Flux<Media> findPage(String q, boolean bookmarkedOnly, int size, int offset);

    /** 목록 total — q·bookmarkedOnly 동일 조건. */
    Mono<Long> countPage(String q, boolean bookmarkedOnly);

    /**
     * ref-count(D5) — 어느 글 본문(post.body)에서든 이 url 이 참조되면 true. LIKE 와일드카드
     * {@code % _ \} 는 이스케이프해 리터럴로 취급(ESCAPE '\').
     */
    Mono<Boolean> isReferencedByAnyPost(String url);

    /**
     * orphan GC 참조 소스 스캔 (M14-D1, 최대 포괄) — 미디어 url 이 박힐 수 있는 모든 텍스트 블롭을 방출한다:
     * 글마다 {@code body || cover_image || og_image} 를 합친 1행 + {@code site_setting} 값 전부(JSONB 텍스트
     * 캐스팅). 호출측은 각 블롭에서 media url(base/variant) 부분문자열 매칭으로 참조집합을 산출한다.
     */
    Flux<String> findReferenceTexts();

    /**
     * 라이브러리 목록 — sort·format 필터 포함(M24.1). sort 는 화이트리스트 enum 으로만 허용(임의 컬럼 주입 차단).
     * bookmarkedOnly=true 면 bookmarked=true 인 것만. q·bookmarkedOnly·format 은 AND 결합.
     */
    Flux<Media> findPage(String q, boolean bookmarkedOnly, String sort, String format, int size, int offset);

    /** 목록 total — q·bookmarkedOnly·sort·format 동일 조건(count 정합, M24.1). */
    Mono<Long> countPage(String q, boolean bookmarkedOnly, String sort, String format);

    /**
     * 미디어 통계 집계(M24.2) — count(*)·SUM(size_bytes)(base 합산). 참조 스캔 없음(결정 로그 2026-06-25).
     * 빈 테이블이면 0/0.
     *
     * @return [totalCount, totalBytes] 2-element array
     */
    Mono<long[]> countAndSumBytes();
}
