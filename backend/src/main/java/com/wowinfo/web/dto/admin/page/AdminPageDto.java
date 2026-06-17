package com.wowinfo.web.dto.admin.page;

import java.time.OffsetDateTime;

/**
 * 관리자 페이지 응답 (M20.3) — 전체 필드(목록·단건). 공개 응답은 별도({@code slug,title,body} 만).
 * {@code system}(M21.2): 시스템 페이지 마커 — 프론트가 배지·slug 잠금·삭제 비활성을 판단한다.
 * 관리 응답의 {@code body} 는 raw(토큰 그대로 — 편집용). 공개 응답만 토큰 치환.
 */
public record AdminPageDto(
        Long id,
        String slug,
        String title,
        String body,
        Integer sortOrder,
        boolean published,
        boolean system,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
