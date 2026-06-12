package com.wowinfo.domain;

/**
 * post_tag — 글-태그 연결 (복합 PK) (data-model §4.5).
 * <p>
 * R2DBC 는 복합 {@code @Id} 를 지원하지 않으므로 {@code @Table} 매핑 대신 단순 값 객체로 둔다.
 * 영속/조회는 {@link com.wowinfo.repository.PostTagRepository} 가 R2dbcEntityTemplate/커스텀 SQL 로 처리한다.
 * 태그 set 갱신 = 전체 삭제 후 재삽입(부록 E).
 *
 * @param postId 글 id
 * @param tagId  태그 id
 */
public record PostTag(Long postId, Long tagId) {}
