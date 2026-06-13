package com.wowinfo.web;

import com.wowinfo.service.upload.ImageProcessingService;
import com.wowinfo.service.upload.StorageService;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.codec.multipart.FilePart;
import reactor.core.publisher.Flux;
import reactor.test.StepVerifier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 업로드 컨트롤러 413 사전 거부 회귀테스트 (team-fix #1, MED DoS).
 * <p>
 * Content-Length 헤더가 max-bytes 를 넘으면 바디를 메모리에 모으기 전(file.content() 구독 전)에 즉시 413 을
 * 내야 한다 — 초대형 바디로 힙을 압박하는 DoS 방어. 한도 이하 헤더는 정상 흐름(body 구독)으로 진행한다.
 */
class AdminUploadControllerTest {

    private static final long MAX = 10L * 1024 * 1024; // 10MB

    private final ImageProcessingService imageProcessingService = mock(ImageProcessingService.class);
    private final StorageService storageService = mock(StorageService.class);
    private final AdminUploadController controller =
            new AdminUploadController(imageProcessingService, storageService, MAX);

    @Test
    void Content_Length가_한도_초과면_바디_읽기_전에_413() {
        FilePart file = mock(FilePart.class, RETURNS_DEEP_STUBS);
        when(file.headers()).thenReturn(headers(MAX + 1));

        StepVerifier.create(controller.upload(file, null))
                .expectErrorSatisfies(err -> {
                    assertThat(err).isInstanceOf(ApiException.class);
                    assertThat(((ApiException) err).getCode()).isEqualTo(ErrorCode.PAYLOAD_TOO_LARGE);
                })
                .verify();

        // 핵심: 바디 스트림은 구독되지 않아야 한다(메모리 버퍼링 회피).
        verify(file, never()).content();
        verify(imageProcessingService, never()).process(org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.anyLong());
    }

    @Test
    void Content_Length가_한도_이하면_바디를_읽는다() {
        FilePart file = mock(FilePart.class);
        when(file.headers()).thenReturn(headers(1024));
        // 한도 통과 후 readBytes 가 file.content() 를 구독함을 확인(빈 스트림 → 빈 파일 422 로 귀결).
        when(file.content()).thenReturn(Flux.empty());

        StepVerifier.create(controller.upload(file, null))
                .expectErrorSatisfies(err -> {
                    assertThat(err).isInstanceOf(ApiException.class);
                    // 빈 파일 → VALIDATION_FAILED(422). 중요한 건 413 사전거부에 걸리지 않고 바디 단계로 진입한 것.
                    assertThat(((ApiException) err).getCode()).isEqualTo(ErrorCode.VALIDATION_FAILED);
                })
                .verify();

        verify(file).content();
    }

    private static HttpHeaders headers(long contentLength) {
        HttpHeaders h = new HttpHeaders();
        h.setContentLength(contentLength);
        return h;
    }
}
