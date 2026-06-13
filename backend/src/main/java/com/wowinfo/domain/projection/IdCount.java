package com.wowinfo.domain.projection;

/**
 * id → count 집계 프로젝션 — 관리 목록의 "글 수" 일괄 집계용(N+1 회피).
 * <p>
 * 카테고리({@code post.category_id} GROUP BY)·태그({@code post_tag.tag_id} GROUP BY) 양쪽에서 재사용한다.
 * 서비스가 {@code Map<Long, Long>} 로 접어 목록 DTO 에 postCount 를 주입한다.
 *
 * @param id    그룹 키(category.id 또는 tag.id)
 * @param count 해당 키의 글 수
 */
public record IdCount(Long id, Long count) {}
