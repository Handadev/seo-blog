package com.wowinfo.web.error;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.Map;

/**
 * 단일 에러 응답 포맷 (api-spec §1.4): {@code {error:{code,message,fields?}}}.
 * <p>
 * {@code fields} 는 검증 실패(필드 단위 사유)에만 존재하고, 그 외에는 직렬화에서 생략된다.
 */
public record ApiError(Body error) {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Body(String code, String message, Map<String, String> fields) {
    }

    public static ApiError of(String code, String message) {
        return new ApiError(new Body(code, message, null));
    }

    public static ApiError of(String code, String message, Map<String, String> fields) {
        // 빈 맵은 fields 미노출과 동일하게 처리한다.
        return new ApiError(new Body(code, message, (fields == null || fields.isEmpty()) ? null : fields));
    }
}
