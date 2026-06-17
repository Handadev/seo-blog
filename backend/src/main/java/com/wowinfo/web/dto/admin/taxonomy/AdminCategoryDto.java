package com.wowinfo.web.dto.admin.taxonomy;

import com.wowinfo.domain.jsonb.HomeLayoutBlock;

import java.util.List;

/**
 * 관리자 카테고리 응답 (api-spec §5.4, screen-spec §5.7) — 공개 {@code CategoryDto}(2.4) + {@code postCount}.
 * <p>
 * 공개 조회 회귀를 막기 위해 공개 DTO 를 건드리지 않고 admin 목록 전용으로 분리한다(screen-spec 의 "글 수" 컬럼 근거).
 * {@code postCount} 는 해당 카테고리에 매달린 전체 글 수(상태 무관 — 관리자는 임시저장·예약 포함 전부를 관리한다,
 * {@code CategoryRepository.countPostsByCategoryId} 와 동일 의미). 집계는 단일 GROUP BY 로 일괄(N+1 회피).
 *
 * @param id          카테고리 id
 * @param slug        slug
 * @param name        표시명
 * @param color       oklch 색 문자열
 * @param sortOrder   정렬 순서
 * @param description 히어로 설명(nullable)
 * @param subTags     서브탭 큐레이션 태그 slug 배열(기본 [])
 * @param layout      카테고리별 레이아웃 블록 배열(M20.2, 기본 [])
 * @param postCount   매달린 전체 글 수(상태 무관)
 */
public record AdminCategoryDto(
        Long id,
        String slug,
        String name,
        String color,
        Integer sortOrder,
        String description,
        List<String> subTags,
        List<HomeLayoutBlock> layout,
        long postCount) {
}
