package com.wowinfo.web.error;

import org.springframework.core.codec.DecodingException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.support.WebExchangeBindException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebInputException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 전역 예외 → 단일 {@link ApiError} 포맷 변환 (api-spec §1.4·§1.5).
 * <p>
 * WebFlux 컨트롤러 예외를 가로채 코드표 매핑을 적용한다. 매핑되지 않는 예외는 500 {@code INTERNAL_ERROR}.
 * <ul>
 *   <li>{@link ApiException} → 코드별 status (rate limit 시 {@code Retry-After} 동반 가능)</li>
 *   <li>{@link WebExchangeBindException} (@Valid 바디/객체 검증 실패) → 422 {@code VALIDATION_FAILED} + fields</li>
 *   <li>{@link ServerWebInputException} (JSON 파싱·타입 변환 실패) → 400 {@code BAD_REQUEST}
 *       (잘못된 enum 쿼리 파라미터의 422 매핑은 각 컨트롤러/서비스가 {@link ApiException} 으로 던진다 — api-spec §4.1 비고)</li>
 * </ul>
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiError> handleApi(ApiException ex) {
        ErrorCode code = ex.getCode();
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(code.status())
                .contentType(MediaType.APPLICATION_JSON);
        return builder.body(ApiError.of(code.name(), ex.getMessage(), ex.getFields()));
    }

    /** @Valid 바디/폼 객체 검증 실패 → 422 VALIDATION_FAILED(필드 사유 포함). */
    @ExceptionHandler(WebExchangeBindException.class)
    public ResponseEntity<ApiError> handleBind(WebExchangeBindException ex) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError fe : ex.getFieldErrors()) {
            fields.putIfAbsent(fe.getField(),
                    fe.getDefaultMessage() != null ? fe.getDefaultMessage() : "유효하지 않은 값입니다.");
        }
        ErrorCode code = ErrorCode.VALIDATION_FAILED;
        return ResponseEntity.status(code.status())
                .contentType(MediaType.APPLICATION_JSON)
                .body(ApiError.of(code.name(), code.defaultMessage(), fields));
    }

    /**
     * JSON 파싱/디코딩·타입 변환 등 입력 형식 오류 → 400 BAD_REQUEST.
     * (WebExchangeBindException 은 ServerWebInputException 의 하위라 위 핸들러가 먼저 잡는다.)
     */
    @ExceptionHandler(ServerWebInputException.class)
    public ResponseEntity<ApiError> handleInput(ServerWebInputException ex) {
        ErrorCode code = ErrorCode.BAD_REQUEST;
        String message = (ex.getCause() instanceof DecodingException)
                ? "요청 본문을 해석할 수 없습니다."
                : code.defaultMessage();
        return ResponseEntity.status(code.status())
                .contentType(MediaType.APPLICATION_JSON)
                .body(ApiError.of(code.name(), message));
    }

    /** 그 외 status 예외(예: 404 라우팅) → 보수적으로 status 보존, 본문은 단일 포맷. */
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiError> handleStatus(ResponseStatusException ex) {
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        ErrorCode code = switch (status == null ? HttpStatus.INTERNAL_SERVER_ERROR : status) {
            case NOT_FOUND -> ErrorCode.RESOURCE_NOT_FOUND;
            case BAD_REQUEST -> ErrorCode.BAD_REQUEST;
            case UNAUTHORIZED -> ErrorCode.UNAUTHENTICATED;
            case FORBIDDEN -> ErrorCode.FORBIDDEN;
            case METHOD_NOT_ALLOWED, NOT_ACCEPTABLE -> ErrorCode.BAD_REQUEST;
            case UNSUPPORTED_MEDIA_TYPE -> ErrorCode.UNSUPPORTED_MEDIA_TYPE;
            default -> ErrorCode.INTERNAL_ERROR;
        };
        return ResponseEntity.status(code.status())
                .contentType(MediaType.APPLICATION_JSON)
                .body(ApiError.of(code.name(), code.defaultMessage()));
    }

    /** 매핑되지 않은 모든 예외 → 500 INTERNAL_ERROR(상세는 로그로만). */
    @ExceptionHandler(Throwable.class)
    public ResponseEntity<ApiError> handleAny(Throwable ex) {
        log.error("Unhandled exception", ex);
        ErrorCode code = ErrorCode.INTERNAL_ERROR;
        return ResponseEntity.status(code.status())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .contentType(MediaType.APPLICATION_JSON)
                .body(ApiError.of(code.name(), code.defaultMessage()));
    }
}
