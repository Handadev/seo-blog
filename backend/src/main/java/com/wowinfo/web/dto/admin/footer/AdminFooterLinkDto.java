package com.wowinfo.web.dto.admin.footer;

/** 관리자 푸터 링크 응답 (M20.3) — 편집용 전체 필드. */
public record AdminFooterLinkDto(
        Long id,
        Long groupId,
        String label,
        String pageSlug,
        String externalHref,
        Integer sortOrder) {
}
