package com.wowinfo.repository;

import com.wowinfo.domain.enums.PostType;

/**
 * 관리자 글 목록 조회 조건 (api-spec §5.1.4) — {@link PostRepositoryCustom#findAdminList} 입력.
 * <p>
 * 공개 목록과 달리 DRAFT·예약 포함. {@code statusFilter} 는 파생 필터를 표현하는 enum:
 * {@code ALL}(전체)·{@code PUBLISHED}·{@code DRAFT}·{@code SCHEDULED}(=DRAFT AND published_at &gt; now()).
 *
 * @param statusFilter 상태 파생 필터(필수, 기본 ALL)
 * @param type         글 종류 필터(null 허용)
 * @param categorySlug 카테고리 slug 필터(null 허용)
 * @param q            제목 ILIKE 검색어(null 허용)
 * @param sort         정렬 기준(기본 LATEST=updated_at DESC)
 * @param size         페이지 크기(1~50, 호출 전 클램프 가정)
 * @param offset       SQL OFFSET
 */
public record AdminPostQuery(
        AdminStatusFilter statusFilter,
        PostType type,
        String categorySlug,
        String q,
        AdminPostSort sort,
        int size,
        long offset) {

    /** 관리자 목록 상태 필터(파생) — SCHEDULED 는 DRAFT∧미래 published_at. */
    public enum AdminStatusFilter {
        ALL,
        PUBLISHED,
        DRAFT,
        SCHEDULED
    }
}
