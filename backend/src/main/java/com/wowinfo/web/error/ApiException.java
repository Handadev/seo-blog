package com.wowinfo.web.error;

import lombok.Getter;

import java.util.Map;

/**
 * 도메인/서비스 계층이 던지는 표준 예외 — {@link ErrorCode} 와 1:1 매핑.
 * <p>
 * {@link GlobalExceptionHandler} 가 이를 받아 {@link ApiError} 단일 포맷 + 코드별 HTTP status 로 변환한다.
 * 메시지를 생략하면 {@link ErrorCode#defaultMessage()} 를 사용한다.
 */
@Getter
public class ApiException extends RuntimeException {

    private final ErrorCode code;
    private final transient Map<String, String> fields;

    public ApiException(ErrorCode code) {
        this(code, code.defaultMessage(), null);
    }

    public ApiException(ErrorCode code, String message) {
        this(code, message, null);
    }

    public ApiException(ErrorCode code, String message, Map<String, String> fields) {
        super(message != null ? message : code.defaultMessage());
        this.code = code;
        this.fields = fields;
    }

    /** 자주 쓰는 단축 생성자. */
    public static ApiException postNotFound() {
        return new ApiException(ErrorCode.POST_NOT_FOUND);
    }

    public static ApiException resourceNotFound() {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND);
    }

    public static ApiException validation(String message, Map<String, String> fields) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, message, fields);
    }
}
