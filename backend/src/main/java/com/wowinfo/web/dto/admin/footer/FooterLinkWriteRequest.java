package com.wowinfo.web.dto.admin.footer;

/**
 * 푸터 링크 생성/수정 요청 (M20.3). {@code pageSlug}/{@code externalHref} 중 정확히 하나(서비스 검증, 422).
 *
 * @param groupId      부모 그룹 id(필수, 미존재 404)
 * @param label        표시 텍스트(필수)
 * @param pageSlug     내부 페이지 slug(externalHref 와 배타) — 공개 href {@code /p/{pageSlug}}
 * @param externalHref 외부 URL(pageSlug 와 배타)
 * @param sortOrder    정렬 순서(미지정 시 0)
 */
public record FooterLinkWriteRequest(
        Long groupId,
        String label,
        String pageSlug,
        String externalHref,
        Integer sortOrder) {
}
