package com.wowinfo.web.dto;

import java.util.List;

/**
 * 페이징 응답 래퍼 (api-spec §1.6).
 * <p>
 * {@code page} 는 0-base, {@code size} 는 클램프된 실제 적용값(기본 20, 최대 50). {@code totalPages} 는
 * {@code totalElements} 와 {@code size} 로 파생한다(size 0 방어 포함).
 */
public record PageResponse<T>(
        List<T> content,
        int page,
        int size,
        long totalElements,
        int totalPages) {

    public static <T> PageResponse<T> of(List<T> content, int page, int size, long totalElements) {
        int totalPages = size <= 0 ? 0 : (int) ((totalElements + size - 1) / size);
        return new PageResponse<>(content, page, size, totalElements, totalPages);
    }
}
