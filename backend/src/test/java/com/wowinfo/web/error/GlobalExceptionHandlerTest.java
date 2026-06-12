package com.wowinfo.web.error;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.support.WebExchangeBindException;
import org.springframework.web.server.ServerWebInputException;

import java.lang.reflect.Method;
import java.util.Map;

import org.springframework.core.MethodParameter;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.BindingResult;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * GlobalExceptionHandler 단위 검증 (api-spec §1.4·§1.5) — 컨테이너/스프링 컨텍스트 불필요.
 * 모든 에러가 단일 {error:{code,message,fields?}} 포맷 + 코드별 status 로 매핑되는지 본다.
 */
class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void apiException_mapsToCodeStatusAndSingleFormat() {
        ResponseEntity<ApiError> res = handler.handleApi(ApiException.postNotFound());

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(res.getBody().error().code()).isEqualTo("POST_NOT_FOUND");
        assertThat(res.getBody().error().message()).isNotBlank();
        assertThat(res.getBody().error().fields()).isNull();
    }

    @Test
    void apiException_withFields_includesFields() {
        ResponseEntity<ApiError> res = handler.handleApi(
                ApiException.validation("입력값을 확인해 주세요.", Map.of("sort", "허용되지 않은 값입니다.")));

        assertThat(res.getStatusCode().value()).isEqualTo(422);
        assertThat(res.getBody().error().code()).isEqualTo("VALIDATION_FAILED");
        assertThat(res.getBody().error().fields()).containsEntry("sort", "허용되지 않은 값입니다.");
    }

    @Test
    void bindException_mapsTo422WithFields() throws Exception {
        Method m = Sample.class.getDeclaredMethod("handle", String.class);
        MethodParameter param = new MethodParameter(m, 0);
        BindingResult br = new BeanPropertyBindingResult("target", "target");
        br.addError(new org.springframework.validation.FieldError("target", "title", "필수 항목입니다."));
        WebExchangeBindException ex = new WebExchangeBindException(param, br);

        ResponseEntity<ApiError> res = handler.handleBind(ex);

        assertThat(res.getStatusCode().value()).isEqualTo(422);
        assertThat(res.getBody().error().code()).isEqualTo("VALIDATION_FAILED");
        assertThat(res.getBody().error().fields()).containsEntry("title", "필수 항목입니다.");
    }

    @Test
    void serverWebInputException_mapsTo400() {
        ResponseEntity<ApiError> res = handler.handleInput(
                new ServerWebInputException("bad json"));

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(res.getBody().error().code()).isEqualTo("BAD_REQUEST");
    }

    @Test
    void unknown_mapsTo500() {
        ResponseEntity<ApiError> res = handler.handleAny(new IllegalStateException("boom"));

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(res.getBody().error().code()).isEqualTo("INTERNAL_ERROR");
    }

    @Test
    void apiError_serializesWithoutFieldsWhenAbsent() throws Exception {
        String json = mapper.writeValueAsString(ApiError.of("POST_NOT_FOUND", "글을 찾을 수 없습니다."));
        assertThat(json).contains("\"error\"").contains("POST_NOT_FOUND");
        assertThat(json).doesNotContain("fields");
    }

    @SuppressWarnings("unused")
    static class Sample {
        void handle(String body) {
        }
    }
}
