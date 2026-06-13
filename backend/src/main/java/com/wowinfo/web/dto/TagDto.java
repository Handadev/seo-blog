package com.wowinfo.web.dto;

/** Tag 응답 DTO (api-spec §2.5). 인기 태그(postCount 동반)는 별도 {@link TagWithCountDto}. */
public record TagDto(Long id, String slug, String name) {
}
