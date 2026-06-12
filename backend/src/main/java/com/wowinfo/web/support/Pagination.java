package com.wowinfo.web.support;

import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;

import java.util.Map;

/**
 * 페이징 파라미터 정규화 (api-spec §1.6).
 * <p>
 * {@code page} 는 0-base(음수 불가 → 422), {@code size} 는 1~50 으로 클램프(초과 시 50, 0 이하 시 기본 20).
 * 클램프 정책은 api-spec §1.6 권장안(초과는 422 대신 상한 적용)을 따른다.
 */
public record Pagination(int page, int size) {

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 50;

    public static Pagination of(Integer page, Integer size) {
        int p = page == null ? 0 : page;
        if (p < 0) {
            throw ApiException.validation(
                    ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("page", "0 이상이어야 합니다."));
        }
        int s = size == null ? DEFAULT_SIZE : size;
        if (s <= 0) {
            s = DEFAULT_SIZE;
        } else if (s > MAX_SIZE) {
            s = MAX_SIZE;
        }
        return new Pagination(p, s);
    }

    /** SQL OFFSET 값. */
    public long offset() {
        return (long) page * size;
    }
}
