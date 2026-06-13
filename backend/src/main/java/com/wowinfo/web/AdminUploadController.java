package com.wowinfo.web;

import com.wowinfo.service.upload.ImageProcessingService;
import com.wowinfo.service.upload.StorageService;
import com.wowinfo.web.dto.upload.ProcessedImage;
import com.wowinfo.web.dto.upload.UploadResponse;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.core.io.buffer.DataBufferLimitException;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.http.HttpStatus;
import org.springframework.http.codec.multipart.FilePart;
import org.springframework.http.codec.multipart.FormFieldPart;
import org.springframework.http.codec.multipart.Part;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * 이미지 업로드 API (api-spec §5.2) — {@code POST /api/admin/upload}, EDITOR 이상(권한은 SecurityConfig).
 * <p>
 * multipart {@code file}(필수)·{@code alt}(옵션) 수신 → {@link ImageProcessingService} 검증·변환 →
 * 날짜+해시 샤딩 key 로 {@link StorageService} 저장 → url+variants+크기 응답(201). 블로킹 디코드/인코드/IO 는
 * {@code boundedElastic} 에서 수행한다.
 */
@RestController
@RequestMapping("/api/admin/upload")
public class AdminUploadController {

    private final ImageProcessingService imageProcessingService;
    private final StorageService storageService;
    private final long maxBytes;

    public AdminUploadController(ImageProcessingService imageProcessingService,
                                 StorageService storageService,
                                 @Value("${app.upload.max-bytes:10485760}") long maxBytes) {
        this.imageProcessingService = imageProcessingService;
        this.storageService = storageService;
        this.maxBytes = maxBytes;
    }

    @PostMapping(consumes = "multipart/form-data")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<UploadResponse> upload(@RequestPart("file") FilePart file,
                                       @RequestPart(value = "alt", required = false) Part alt) {
        // ① 사전 거부: Content-Length 헤더가 한도를 넘으면 바디를 메모리에 모으기 전(join 이전)에 즉시 413
        //    — 초대형 바디로 힙을 압박하는 DoS 를 사전 차단(브라우저가 part Content-Length 를 안 줄 수도 있어
        //    best-effort, ② DataBufferLimitException 매핑·③ join 후 10MB 재검사와 함께 다층 방어).
        long declared = file.headers().getContentLength();
        if (declared > maxBytes) {
            return Mono.error(new ApiException(ErrorCode.PAYLOAD_TOO_LARGE,
                    "허용 용량(" + maxBytes + " bytes)을 초과했습니다."));
        }
        return Mono.zip(readBytes(file), readAlt(alt).defaultIfEmpty(""))
                .flatMap(tuple -> {
                    byte[] bytes = tuple.getT1();
                    String altText = tuple.getT2().isBlank() ? null : tuple.getT2();
                    return process(bytes, altText);
                });
    }

    /** 검증·변환·저장을 blocking 작업으로 묶어 boundedElastic 에서 실행. */
    private Mono<UploadResponse> process(byte[] bytes, String altText) {
        return Mono.fromCallable(() -> imageProcessingService.process(bytes, bytes.length))
                .subscribeOn(Schedulers.boundedElastic())
                .flatMap(processed -> store(processed, altText));
    }

    /** variants 를 UUID+날짜+해시 샤딩 key 로 저장하고 응답을 조립. base 사이즈가 응답 url 이 된다. */
    private Mono<UploadResponse> store(ProcessedImage processed, String altText) {
        String uuid = UUID.randomUUID().toString().replace("-", "");
        String dir = UploadKey.shardDir(uuid);

        Map<String, String> variantUrls = new LinkedHashMap<>();
        Mono<Void> saves = Mono.empty();
        for (Map.Entry<String, ProcessedImage.Variant> e : processed.variants().entrySet()) {
            String name = e.getKey();
            ProcessedImage.Variant v = e.getValue();
            // base(예: body)는 접미사 없이, 나머지는 -{name} 접미사로 같은 UUID 묶음을 구분.
            String suffix = name.equals(processed.base()) ? "" : "-" + name;
            String key = dir + "/" + uuid + suffix + "." + v.ext();
            saves = saves.then(storageService.save(key, v.bytes()).then());
            variantUrls.put(name, storageService.urlFor(key));
        }

        String baseUrl = variantUrls.get(processed.base());
        return saves.thenReturn(new UploadResponse(
                baseUrl, variantUrls, processed.width(), processed.height(), altText));
    }

    /**
     * FilePart 의 DataBuffer 스트림을 바이트 배열로 모은다. ② {@link DataBufferLimitException}(part 가
     * {@code spring.webflux.multipart.max-disk-usage-per-part} 한도 초과 시 디코더가 던짐)을 413 으로 매핑한다.
     */
    private Mono<byte[]> readBytes(FilePart file) {
        return DataBufferUtils.join(file.content())
                .map(AdminUploadController::toBytesAndRelease)
                .switchIfEmpty(Mono.error(
                        new ApiException(ErrorCode.VALIDATION_FAILED, "파일 파트가 비어 있습니다.")))
                .onErrorMap(DataBufferLimitException.class, ex -> new ApiException(
                        ErrorCode.PAYLOAD_TOO_LARGE, "허용 용량(" + maxBytes + " bytes)을 초과했습니다."));
    }

    /** alt 폼 필드 값(있으면). */
    private Mono<String> readAlt(Part alt) {
        if (alt instanceof FormFieldPart field) {
            return Mono.justOrEmpty(field.value());
        }
        if (alt == null) {
            return Mono.empty();
        }
        return DataBufferUtils.join(alt.content())
                .map(buf -> new String(toBytesAndRelease(buf), java.nio.charset.StandardCharsets.UTF_8));
    }

    private static byte[] toBytesAndRelease(DataBuffer buffer) {
        try {
            byte[] bytes = new byte[buffer.readableByteCount()];
            buffer.read(bytes);
            return bytes;
        } finally {
            DataBufferUtils.release(buffer);
        }
    }
}
