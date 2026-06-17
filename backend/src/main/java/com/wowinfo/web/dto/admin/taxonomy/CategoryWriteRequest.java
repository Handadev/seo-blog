package com.wowinfo.web.dto.admin.taxonomy;

import com.wowinfo.domain.jsonb.HomeLayoutBlock;

import java.util.List;

/**
 * 카테고리 생성/수정 요청 (api-spec §5.4).
 * <p>
 * {@code description} 는 ≤300자(X-22), {@code subTags} 는 화이트리스트로 실재 tag.slug 만 유지(X-23) —
 * 검증/필터는 {@code CategoryAdminService} 가 책임진다. {@code color} 는 oklch 문자열(D-4 — category 가 진실).
 *
 * @param slug        카테고리 slug(필수, 중복 시 409)
 * @param name        표시명(필수)
 * @param color       oklch 색 문자열(예: {@code oklch(0.62 0.15 250)})
 * @param sortOrder   정렬 순서(미지정 시 0)
 * @param description 히어로 설명문(nullable, ≤300자)
 * @param subTags     서브탭 큐레이션 태그 slug 배열(nullable → 빈 배열, 미존재 slug 제거)
 * @param layout      카테고리별 레이아웃 블록 배열(M20.2, nullable → 빈 배열). 홈빌더와 동일 블록 검증(type·opts 화이트리스트)
 */
public record CategoryWriteRequest(
        String slug,
        String name,
        String color,
        Integer sortOrder,
        String description,
        List<String> subTags,
        List<HomeLayoutBlock> layout) {
}
