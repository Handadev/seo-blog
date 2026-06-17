package com.wowinfo.web.dto;

import java.util.List;

/**
 * 공개 푸터 컬럼 응답 (M20.3) — GET /api/footer. 고정 계약: {@code [{title, links:[{label, href}]}]}.
 * <p>
 * 그룹은 sort_order 순, 링크도 sort_order 순. {@code href} 는 내부 페이지({@code page_slug})면
 * {@code /p/{slug}}, 아니면 {@code external_href} 그대로.
 */
public record PublicFooterColumnDto(String title, List<Link> links) {

    /** 푸터 링크 — 표시 라벨 + 최종 href. */
    public record Link(String label, String href) {
    }
}
