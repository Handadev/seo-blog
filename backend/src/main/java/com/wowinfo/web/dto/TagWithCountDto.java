package com.wowinfo.web.dto;

/**
 * 인기 태그 응답 DTO (api-spec §4.9) — {@link TagDto} + 발행글 연결 수.
 * <p>
 * {@code postCount} 는 PUBLISHED 글 연결 수(정렬 근거). 발행글 연결 0건 태그는 응답에서 제외한다.
 * T2.7(worker-2)에서 사용한다.
 */
public record TagWithCountDto(Long id, String slug, String name, long postCount) {
}
