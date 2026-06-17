package com.wowinfo.web.dto;

import com.wowinfo.domain.jsonb.HomeLayoutBlock;

import java.util.List;

/**
 * Category 응답 DTO (api-spec §2.4).
 *
 * @param description nullable — 미입력 시 프론트가 기본문 폴백(X-22)
 * @param subTags     서브탭 큐레이션 태그 slug 배열, 기본 {@code []}(X-23)
 * @param layout      카테고리별 레이아웃 블록 배열(M20.2), 기본 {@code []} — 비어있으면 프론트가 기본 페이지 렌더
 */
public record CategoryDto(
        Long id,
        String slug,
        String name,
        String color,
        Integer sortOrder,
        String description,
        List<String> subTags,
        List<HomeLayoutBlock> layout) {
}
