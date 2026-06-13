package com.wowinfo.repository;

/**
 * 검색 조회 조건 (api-spec §4.6) — {@link PostRepositoryCustom#search} 입력.
 * <p>
 * {@code q}·{@code tagSlug} 중 최소 하나는 non-null(서비스에서 검증). PUBLISHED + 발행도래는 항상 강제.
 *
 * @param q       검색어(title·body ILIKE) — null 이면 태그 단독 검색
 * @param tagSlug 태그 slug 필터 — null 가능
 * @param sort    정렬 기준
 * @param size    페이지 크기(클램프 가정)
 * @param offset  SQL OFFSET
 */
public record SearchQuery(String q, String tagSlug, SearchSort sort, int size, long offset) {
}
