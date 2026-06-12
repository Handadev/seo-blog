package com.wowinfo.repository;

import com.wowinfo.domain.enums.PostType;

/**
 * 글 목록 조회 조건 (api-spec §4.1) — {@link PostRepositoryCustom#findPublishedList} 입력.
 * <p>
 * 모든 필터는 nullable(미지정 = 무필터). 정렬은 {@link PostSort}. PUBLISHED + 발행도래 조건은
 * 리포지토리가 항상 강제한다(예약·DRAFT 제외).
 *
 * @param categorySlug 카테고리 slug 필터(null 허용)
 * @param type         글 종류 필터(null 허용)
 * @param tagSlug      태그 slug 필터(null 허용)
 * @param sort         정렬 기준
 * @param size         페이지 크기(1~50, 호출 전 클램프 가정)
 * @param offset       SQL OFFSET
 */
public record PostListQuery(
        String categorySlug,
        PostType type,
        String tagSlug,
        PostSort sort,
        int size,
        long offset) {
}
