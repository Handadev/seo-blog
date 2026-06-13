package com.wowinfo.web.dto;

import java.util.List;

/**
 * 비페이징 목록 래퍼 — {@code {content: [...]}} (api-spec §4.5·§4.9).
 * <p>
 * 카테고리·인기 태그처럼 전체를 한 번에 내려주는(페이징 메타 불필요) 응답에 사용한다. 페이징 응답은
 * {@link PageResponse} 를 쓴다. T2.5/T2.7(worker-2) 사용.
 */
public record ContentResponse<T>(List<T> content) {

    public static <T> ContentResponse<T> of(List<T> content) {
        return new ContentResponse<>(content);
    }
}
