package com.wowinfo.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.Media;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.service.admin.MediaService;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.upload.ImageProcessingService;
import com.wowinfo.service.upload.ImageProcessingService.TargetFormat;
import com.wowinfo.service.upload.StorageService;
import com.wowinfo.web.dto.upload.ProcessedImage;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.codec.multipart.FilePart;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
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
    private final SiteSettingRepository siteSettingRepository = mock(SiteSettingRepository.class);
    private final MediaService mediaService = mock(MediaService.class);
    private final CurrentAdmin currentAdmin = mock(CurrentAdmin.class);
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final AdminUploadController controller =
            new AdminUploadController(imageProcessingService, storageService,
                    siteSettingRepository, mediaService, currentAdmin, objectMapper, MAX);

    @Test
    void Content_Length가_한도_초과면_바디_읽기_전에_413() {
        FilePart file = mock(FilePart.class, RETURNS_DEEP_STUBS);
        when(file.headers()).thenReturn(headers(MAX + 1));

        StepVerifier.create(controller.upload(file, null, null, null, null))
                .expectErrorSatisfies(err -> {
                    assertThat(err).isInstanceOf(ApiException.class);
                    assertThat(((ApiException) err).getCode()).isEqualTo(ErrorCode.PAYLOAD_TOO_LARGE);
                })
                .verify();

        // 핵심: 바디 스트림은 구독되지 않아야 한다(메모리 버퍼링 회피).
        verify(file, never()).content();
        verify(imageProcessingService, never()).process(any(),
                org.mockito.ArgumentMatchers.anyLong(), any());
    }

    @Test
    void Content_Length가_한도_이하면_바디를_읽는다() {
        FilePart file = mock(FilePart.class);
        when(file.headers()).thenReturn(headers(1024));
        // 한도 통과 후 readBytes 가 file.content() 를 구독함을 확인(빈 스트림 → 빈 파일 422 로 귀결).
        when(file.content()).thenReturn(Flux.empty());

        StepVerifier.create(controller.upload(file, null, null, null, null))
                .expectErrorSatisfies(err -> {
                    assertThat(err).isInstanceOf(ApiException.class);
                    // 빈 파일 → VALIDATION_FAILED(422). 중요한 건 413 사전거부에 걸리지 않고 바디 단계로 진입한 것.
                    assertThat(((ApiException) err).getCode()).isEqualTo(ErrorCode.VALIDATION_FAILED);
                })
                .verify();

        verify(file).content();
    }

    /** AC(M11.1): 허용 외 format 값은 422(이미지 처리에 도달하기 전 거부). */
    @Test
    void 허용_외_format_값은_422() {
        FilePart file = mock(FilePart.class);
        when(file.headers()).thenReturn(headers(1024));
        when(file.content()).thenReturn(Flux.just(bytesBuffer(new byte[]{1, 2, 3, 4})));

        org.springframework.http.codec.multipart.Part format =
                mock(org.springframework.http.codec.multipart.Part.class);
        when(format.content()).thenReturn(Flux.just(
                bytesBuffer("jpg".getBytes(java.nio.charset.StandardCharsets.UTF_8))));

        StepVerifier.create(controller.upload(file, null, format, null, null))
                .expectErrorSatisfies(err -> {
                    assertThat(err).isInstanceOf(ApiException.class);
                    assertThat(((ApiException) err).getCode()).isEqualTo(ErrorCode.VALIDATION_FAILED);
                })
                .verify();

        // 잘못된 포맷이므로 이미지 처리 단계엔 도달하지 않는다.
        verify(imageProcessingService, never()).process(any(),
                org.mockito.ArgumentMatchers.anyLong(), any());
    }

    /** B5(1): format=auto + media.default_format DB행 없음 → WEBP fallback 으로 process 호출. */
    @Test
    void format_auto_이고_설정행_없으면_WEBP_fallback() {
        FilePart file = mock(FilePart.class);
        when(file.headers()).thenReturn(headers(1024));
        when(file.content()).thenReturn(Flux.just(bytesBuffer(new byte[]{1, 2, 3, 4})));

        org.springframework.http.codec.multipart.Part format =
                mock(org.springframework.http.codec.multipart.Part.class);
        when(format.content()).thenReturn(Flux.just(
                bytesBuffer("auto".getBytes(java.nio.charset.StandardCharsets.UTF_8))));

        // media.default_format 행 없음 → empty.
        when(siteSettingRepository.findById(anyString())).thenReturn(Mono.empty());
        // 처리 결과(내용 무관) — store 단계가 진행되도록 최소 variant 1건.
        ProcessedImage processed = ProcessedImage.builder()
                .variant("body", "webp", new byte[]{9}).base("body").dimensions(10, 10).build();
        when(imageProcessingService.process(any(), anyLong(), eq(TargetFormat.WEBP))).thenReturn(processed);
        when(storageService.save(anyString(), any())).thenAnswer(inv -> Mono.just(inv.getArgument(0)));
        when(storageService.urlFor(anyString())).thenAnswer(inv -> "/uploads/" + inv.getArgument(0));
        // M13: dedup 미스(empty) → save 로 신규 기록. uploaded_by 컨텍스트 없음(unit) → requireId empty.
        when(mediaService.findExisting(anyString(), anyString())).thenReturn(Mono.empty());
        when(mediaService.save(any())).thenAnswer(inv -> Mono.just(inv.getArgument(0)));
        when(currentAdmin.requireId()).thenReturn(Mono.empty());

        StepVerifier.create(controller.upload(file, null, format, null, null))
                .expectNextCount(1)
                .verifyComplete();

        // auto → WEBP 로 해석되어 process 가 WEBP 로 호출됐는지 확인.
        verify(imageProcessingService).process(any(), anyLong(), eq(TargetFormat.WEBP));
    }

    /** M13 bounded-fix: usage="cover_og" → media.usage 에 "cover_og" 로 저장됨을 단언. */
    @Test
    void usage_cover_og_이면_media_usage가_cover_og_로_저장된다() {
        AtomicReference<Media> saved = new AtomicReference<>();

        FilePart file = mock(FilePart.class);
        when(file.headers()).thenReturn(headers(1024));
        when(file.content()).thenReturn(Flux.just(bytesBuffer(new byte[]{1, 2, 3, 4})));

        org.springframework.http.codec.multipart.Part format =
                mock(org.springframework.http.codec.multipart.Part.class);
        when(format.content()).thenReturn(Flux.just(
                bytesBuffer("auto".getBytes(java.nio.charset.StandardCharsets.UTF_8))));

        org.springframework.http.codec.multipart.Part usagePart =
                mock(org.springframework.http.codec.multipart.Part.class);
        when(usagePart.content()).thenReturn(Flux.just(
                bytesBuffer("cover_og".getBytes(java.nio.charset.StandardCharsets.UTF_8))));

        when(siteSettingRepository.findById(anyString())).thenReturn(Mono.empty());
        ProcessedImage processed = ProcessedImage.builder()
                .variant("body", "webp", new byte[]{9}).base("body").dimensions(10, 10).build();
        when(imageProcessingService.process(any(), anyLong(), eq(TargetFormat.WEBP))).thenReturn(processed);
        when(storageService.save(anyString(), any())).thenAnswer(inv -> Mono.just(inv.getArgument(0)));
        when(storageService.urlFor(anyString())).thenAnswer(inv -> "/uploads/" + inv.getArgument(0));
        when(mediaService.findExisting(anyString(), anyString())).thenReturn(Mono.empty());
        when(mediaService.save(any())).thenAnswer(inv -> {
            Media m = inv.getArgument(0);
            saved.set(m);
            return Mono.just(m);
        });
        when(currentAdmin.requireId()).thenReturn(Mono.empty());

        StepVerifier.create(controller.upload(file, null, format, null, usagePart))
                .expectNextCount(1)
                .verifyComplete();

        assertThat(saved.get().getUsage()).isEqualTo("cover_og");
    }

    /** M13 bounded-fix 회귀: usage 부재 → media.usage=null. */
    @Test
    void usage_미설정이면_null_로_저장된다() {
        AtomicReference<Media> saved = new AtomicReference<>();

        FilePart file = mock(FilePart.class);
        when(file.headers()).thenReturn(headers(1024));
        when(file.content()).thenReturn(Flux.just(bytesBuffer(new byte[]{1, 2, 3, 4})));

        org.springframework.http.codec.multipart.Part format =
                mock(org.springframework.http.codec.multipart.Part.class);
        when(format.content()).thenReturn(Flux.just(
                bytesBuffer("auto".getBytes(java.nio.charset.StandardCharsets.UTF_8))));

        when(siteSettingRepository.findById(anyString())).thenReturn(Mono.empty());
        ProcessedImage processed = ProcessedImage.builder()
                .variant("body", "webp", new byte[]{9}).base("body").dimensions(10, 10).build();
        when(imageProcessingService.process(any(), anyLong(), eq(TargetFormat.WEBP))).thenReturn(processed);
        when(storageService.save(anyString(), any())).thenAnswer(inv -> Mono.just(inv.getArgument(0)));
        when(storageService.urlFor(anyString())).thenAnswer(inv -> "/uploads/" + inv.getArgument(0));
        when(mediaService.findExisting(anyString(), anyString())).thenReturn(Mono.empty());
        when(mediaService.save(any())).thenAnswer(inv -> {
            Media m = inv.getArgument(0);
            saved.set(m);
            return Mono.just(m);
        });
        when(currentAdmin.requireId()).thenReturn(Mono.empty());

        StepVerifier.create(controller.upload(file, null, format, null, null))
                .expectNextCount(1)
                .verifyComplete();

        assertThat(saved.get().getUsage()).isNull();
    }

    /** M13 bounded-fix 회귀: usage="body" → media.usage="body" 로 저장. */
    @Test
    void usage_body이면_body_로_저장된다() {
        AtomicReference<Media> saved = new AtomicReference<>();

        FilePart file = mock(FilePart.class);
        when(file.headers()).thenReturn(headers(1024));
        when(file.content()).thenReturn(Flux.just(bytesBuffer(new byte[]{5, 6, 7, 8})));

        org.springframework.http.codec.multipart.Part format =
                mock(org.springframework.http.codec.multipart.Part.class);
        when(format.content()).thenReturn(Flux.just(
                bytesBuffer("auto".getBytes(java.nio.charset.StandardCharsets.UTF_8))));

        org.springframework.http.codec.multipart.Part usagePart =
                mock(org.springframework.http.codec.multipart.Part.class);
        when(usagePart.content()).thenReturn(Flux.just(
                bytesBuffer("body".getBytes(java.nio.charset.StandardCharsets.UTF_8))));

        when(siteSettingRepository.findById(anyString())).thenReturn(Mono.empty());
        ProcessedImage processed = ProcessedImage.builder()
                .variant("body", "webp", new byte[]{9}).base("body").dimensions(10, 10).build();
        when(imageProcessingService.process(any(), anyLong(), eq(TargetFormat.WEBP))).thenReturn(processed);
        when(storageService.save(anyString(), any())).thenAnswer(inv -> Mono.just(inv.getArgument(0)));
        when(storageService.urlFor(anyString())).thenAnswer(inv -> "/uploads/" + inv.getArgument(0));
        when(mediaService.findExisting(anyString(), anyString())).thenReturn(Mono.empty());
        when(mediaService.save(any())).thenAnswer(inv -> {
            Media m = inv.getArgument(0);
            saved.set(m);
            return Mono.just(m);
        });
        when(currentAdmin.requireId()).thenReturn(Mono.empty());

        StepVerifier.create(controller.upload(file, null, format, null, usagePart))
                .expectNextCount(1)
                .verifyComplete();

        assertThat(saved.get().getUsage()).isEqualTo("body");
    }

    private static org.springframework.core.io.buffer.DataBuffer bytesBuffer(byte[] bytes) {
        return org.springframework.core.io.buffer.DefaultDataBufferFactory.sharedInstance.wrap(bytes);
    }

    private static HttpHeaders headers(long contentLength) {
        HttpHeaders h = new HttpHeaders();
        h.setContentLength(contentLength);
        return h;
    }
}
