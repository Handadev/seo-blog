package com.wowinfo.domain.projection;

/**
 * 인기 태그 집계 프로젝션 — tag × PUBLISHED 발행글 연결 수 (api-spec §4.9, X-17).
 * <p>
 * {@code post_tag} ⋈ {@code post}(status=PUBLISHED) 집계 결과의 리포지토리 매핑 전용 캐리어.
 * 발행글 연결 0건 태그는 쿼리의 {@code HAVING COUNT > 0} 으로 제외된다(thin 태그 차단).
 * 컨트롤러/서비스에서 응답 DTO(web/dto.TagWithCount)로 변환한다.
 *
 * @param id        tag.id
 * @param slug      tag.slug
 * @param name      tag.name
 * @param postCount PUBLISHED 글 연결 수(정렬 근거)
 */
public record TagPopularity(Long id, String slug, String name, Long postCount) {}
