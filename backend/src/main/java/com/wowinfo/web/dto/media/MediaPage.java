package com.wowinfo.web.dto.media;

import java.util.List;

/**
 * 미디어 라이브러리 페이징 응답 (M13, GET /api/admin/media).
 *
 * @param items   현재 페이지 항목(created_at DESC)
 * @param page    요청 페이지(0-base)
 * @param size    페이지 크기
 * @param total   조건 전체 건수
 * @param hasMore 다음 페이지 존재 여부
 */
public record MediaPage(
        List<MediaItem> items,
        int page,
        int size,
        long total,
        boolean hasMore
) {
}
