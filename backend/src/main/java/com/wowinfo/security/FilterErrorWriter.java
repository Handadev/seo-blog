package com.wowinfo.security;

import com.wowinfo.web.error.ErrorCode;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpResponse;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;

/**
 * 보안 WebFilter(CSRF·rate limit)가 단일 {@code ApiError} 포맷으로 직접 응답을 쓰기 위한 헬퍼 (api-spec §1.4).
 * <p>
 * {@code @RestControllerAdvice}({@code GlobalExceptionHandler})는 컨트롤러 디스패치 예외만 잡으므로, 필터
 * 레벨에서 거르는 요청은 여기서 status·본문·헤더를 직접 작성한다. 본문은 {@code {error:{code,message}}} 로
 * 고정 — code/message 는 내부 상수(코드명·기본 메시지)라 JSON 인젝션 우려가 없어 수동 직렬화한다(Jackson 2/3
 * 버전 결합 회피).
 */
final class FilterErrorWriter {

    private FilterErrorWriter() {
    }

    static Mono<Void> write(ServerHttpResponse response, ErrorCode code, String message, Long retryAfterSeconds) {
        response.setStatusCode(code.status());
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        response.getHeaders().set(HttpHeaders.CACHE_CONTROL, "no-store");
        if (retryAfterSeconds != null) {
            response.getHeaders().set(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
        }
        String body = "{\"error\":{\"code\":\"" + code.name() + "\",\"message\":\""
                + escape(message != null ? message : code.defaultMessage()) + "\"}}";
        DataBuffer buffer = response.bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
        return response.writeWith(Mono.just(buffer));
    }

    /** JSON 문자열 이스케이프(따옴표·역슬래시·제어문자). */
    private static String escape(String s) {
        StringBuilder sb = new StringBuilder(s.length() + 8);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                }
            }
        }
        return sb.toString();
    }
}
