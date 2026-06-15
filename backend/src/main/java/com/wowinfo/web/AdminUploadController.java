package com.wowinfo.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.Media;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.service.admin.MediaService;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.upload.ImageProcessingService;
import com.wowinfo.service.upload.ImageProcessingService.TargetFormat;
import com.wowinfo.service.upload.StorageService;
import com.wowinfo.web.dto.upload.ProcessedImage;
import com.wowinfo.web.dto.upload.UploadResponse;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * 이미지 업로드 API (api-spec §5.2, M13 확장) — {@code POST /api/admin/upload}, EDITOR 이상(권한은 SecurityConfig).
 * <p>
 * multipart {@code file}(필수)·{@code alt}(옵션)·{@code format}(옵션)·{@code filename}(옵션, D8)·{@code usage}
 * (옵션 body|cover|og) 수신 → {@link ImageProcessingService} 검증·변환 → 날짜+해시 샤딩 key 로
 * {@link StorageService} 저장 → 영구 {@code media} 레코드 dedup 기록(M13) → 응답(201).
 * <p>
 * dedup(D1b): 원본 바이트 SHA-256 + 해석된 포맷이 이미 있으면 <b>기존 레코드를 반환</b>하고 파일을 재저장하지
 * 않는다. 업로드 경로가 하나뿐이므로 커버/OG(format=webp) 업로드도 자동으로 media 에 기록된다(D7).
 * {@code format}(M11.1)은 {@code auto|webp|avif|original}(기본 {@code auto})이며, {@code auto} 는 사이트 설정
 * {@code media.default_format}({@code webp|avif}, 부재/오류 시 {@code webp})으로 해석한다. 허용 외 값은 422.
 */
@RestController
@RequestMapping("/api/admin/upload")
public class AdminUploadController {

    private static final Logger log = LoggerFactory.getLogger(AdminUploadController.class);

    /** 사이트 기본 포맷 설정 키(M11.2 SettingsAdminService 와 동일) — 'auto' 해석에 읽는다. */
    private static final String KEY_MEDIA_FORMAT = "media.default_format";

    /** 출처 메타 허용값(D7) — 그 외/빈값은 null 로 저장. */
    private static final java.util.Set<String> ALLOWED_USAGE = java.util.Set.of("body", "cover", "og", "cover_og");

    private final ImageProcessingService imageProcessingService;
    private final StorageService storageService;
    private final SiteSettingRepository siteSettingRepository;
    private final MediaService mediaService;
    private final CurrentAdmin currentAdmin;
    private final ObjectMapper objectMapper;
    private final long maxBytes;

    public AdminUploadController(ImageProcessingService imageProcessingService,
                                 StorageService storageService,
                                 SiteSettingRepository siteSettingRepository,
                                 MediaService mediaService,
                                 CurrentAdmin currentAdmin,
                                 ObjectMapper r2dbcObjectMapper,
                                 @Value("${app.upload.max-bytes:10485760}") long maxBytes) {
        this.imageProcessingService = imageProcessingService;
        this.storageService = storageService;
        this.siteSettingRepository = siteSettingRepository;
        this.mediaService = mediaService;
        this.currentAdmin = currentAdmin;
        this.objectMapper = r2dbcObjectMapper;
        this.maxBytes = maxBytes;
    }

    @PostMapping(consumes = "multipart/form-data")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<UploadResponse> upload(@RequestPart("file") FilePart file,
                                       @RequestPart(value = "alt", required = false) Part alt,
                                       @RequestPart(value = "format", required = false) Part format,
                                       @RequestPart(value = "filename", required = false) Part filename,
                                       @RequestPart(value = "usage", required = false) Part usage) {
        // ① 사전 거부: Content-Length 헤더가 한도를 넘으면 바디를 메모리에 모으기 전(join 이전)에 즉시 413
        //    — 초대형 바디로 힙을 압박하는 DoS 를 사전 차단(브라우저가 part Content-Length 를 안 줄 수도 있어
        //    best-effort, ② DataBufferLimitException 매핑·③ join 후 10MB 재검사와 함께 다층 방어).
        long declared = file.headers().getContentLength();
        if (declared > maxBytes) {
            return Mono.error(new ApiException(ErrorCode.PAYLOAD_TOO_LARGE,
                    "허용 용량(" + maxBytes + " bytes)을 초과했습니다."));
        }
        // D8: filename 미입력 시 첨부 원본명 fallback. part 값 우선, 비면 FilePart.filename().
        String attachedName = file.filename();
        return Mono.zip(
                        readBytes(file),
                        readPart(alt).defaultIfEmpty(""),
                        readPart(format).defaultIfEmpty("auto"),
                        readPart(filename).defaultIfEmpty(""),
                        readPart(usage).defaultIfEmpty(""))
                .flatMap(tuple -> {
                    byte[] bytes = tuple.getT1();
                    String altText = tuple.getT2().isBlank() ? null : tuple.getT2();
                    String formatValue = tuple.getT3().isBlank() ? "auto" : tuple.getT3();
                    String resolvedFilename = MediaService.resolveFilename(tuple.getT4(), attachedName);
                    String usageValue = normalizeUsage(tuple.getT5());
                    return resolveFormat(formatValue)
                            .flatMap(target -> process(bytes, altText, target, resolvedFilename, usageValue));
                });
    }

    /** usage 정규화(D7) — 허용값(body/cover/og)만, 그 외/빈값은 null. */
    private String normalizeUsage(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String v = raw.trim().toLowerCase(Locale.ROOT);
        return ALLOWED_USAGE.contains(v) ? v : null;
    }

    /**
     * 업로드 요청 {@code format} 을 {@link TargetFormat} 으로 해석한다(M11.1). {@code webp|avif|original} 은
     * 그대로 매핑하고, {@code auto} 는 사이트 설정 {@code media.default_format}({@code webp|avif}, 부재/오류 시
     * {@code webp})으로 해석한다. 허용 외 값은 422.
     */
    private Mono<TargetFormat> resolveFormat(String format) {
        return switch (format) {
            case "webp" -> Mono.just(TargetFormat.WEBP);
            case "avif" -> Mono.just(TargetFormat.AVIF);
            case "original" -> Mono.just(TargetFormat.ORIGINAL);
            case "auto" -> siteDefaultFormat();
            default -> Mono.error(new ApiException(ErrorCode.VALIDATION_FAILED,
                    "format 은 auto/webp/avif/original 중 하나여야 합니다."));
        };
    }

    /** 사이트 기본 포맷({@code media.default_format}) → WEBP/AVIF. 부재/역직렬화 실패 시 WEBP fallback. */
    private Mono<TargetFormat> siteDefaultFormat() {
        return siteSettingRepository.findById(KEY_MEDIA_FORMAT)
                .map(this::readFormat)
                .map(f -> "avif".equals(f) ? TargetFormat.AVIF : TargetFormat.WEBP)
                .defaultIfEmpty(TargetFormat.WEBP);
    }

    private String readFormat(SiteSetting setting) {
        if (setting == null || setting.getValue() == null) {
            return "webp";
        }
        try {
            return objectMapper.readValue(setting.getValue().asArray(), String.class);
        } catch (java.io.IOException ex) {
            log.warn("media.default_format 역직렬화 실패 — webp fallback", ex);
            return "webp";
        }
    }

    /** 검증·변환을 blocking 작업으로 묶어 boundedElastic 에서 실행 후 dedup 기록·저장. */
    private Mono<UploadResponse> process(byte[] bytes, String altText, TargetFormat target,
                                         String filename, String usage) {
        String contentHash = sha256Hex(bytes);
        return Mono.fromCallable(() -> imageProcessingService.process(bytes, bytes.length, target))
                .subscribeOn(Schedulers.boundedElastic())
                .flatMap(processed -> recordOrStore(processed, altText, contentHash, filename, usage));
    }

    /**
     * dedup(D1b) → (contentHash, 해석된 포맷)이 이미 있으면 파일 저장 없이 기존 레코드 반환, 없으면 variants
     * 를 디스크 저장 후 media 레코드 insert. 해석된 포맷은 base variant 의 실제 확장자(webp/avif/jpg/png/gif).
     */
    private Mono<UploadResponse> recordOrStore(ProcessedImage processed, String altText,
                                               String contentHash, String filename, String usage) {
        String resolvedFormat = baseExt(processed);
        return mediaService.findExisting(contentHash, resolvedFormat)
                .map(AdminUploadController::toResponse)
                .switchIfEmpty(Mono.defer(() ->
                        storeAndRecord(processed, altText, contentHash, resolvedFormat, filename, usage)));
    }

    /** variants 를 UUID+날짜 샤딩 key 로 저장하고 media 레코드를 insert. */
    private Mono<UploadResponse> storeAndRecord(ProcessedImage processed, String altText,
                                                String contentHash, String resolvedFormat,
                                                String filename, String usage) {
        String uuid = UUID.randomUUID().toString().replace("-", "");
        String dir = UploadKey.shardDir(uuid);

        Map<String, String> variantUrls = new LinkedHashMap<>();
        Mono<Void> saves = Mono.empty();
        long baseSize = 0L;
        for (Map.Entry<String, ProcessedImage.Variant> e : processed.variants().entrySet()) {
            String name = e.getKey();
            ProcessedImage.Variant v = e.getValue();
            // base(예: body)는 접미사 없이, 나머지는 -{name} 접미사로 같은 UUID 묶음을 구분.
            String suffix = name.equals(processed.base()) ? "" : "-" + name;
            String key = dir + "/" + uuid + suffix + "." + v.ext();
            saves = saves.then(storageService.save(key, v.bytes()).then());
            variantUrls.put(name, storageService.urlFor(key));
            if (name.equals(processed.base())) {
                baseSize = v.bytes().length;
            }
        }

        String baseUrl = variantUrls.get(processed.base());
        final long sizeBytes = baseSize;
        final Mono<Void> saveAll = saves;
        // uploaded_by 는 인증 주체(있으면). 컨텍스트가 없어도(단위테스트) null 로 진행.
        return currentAdmin.requireId().onErrorResume(e -> Mono.empty())
                .defaultIfEmpty(0L)
                .flatMap(uid -> {
                    Long uploadedBy = uid == 0L ? null : uid;
                    Media media = Media.builder()
                            .url(baseUrl)
                            .variants(MediaService.toUrlMap(variantUrls))
                            .alt(altText)
                            .width(processed.width())
                            .height(processed.height())
                            .format(resolvedFormat)
                            .sizeBytes(sizeBytes)
                            .contentHash(contentHash)
                            .originalFilename(filename)
                            .usage(usage)
                            .uploadedBy(uploadedBy)
                            .build();
                    // 동시 업로드로 dedup UNIQUE 충돌 시 기존 레코드 재조회(경합 안전). save 가 선행 IO.
                    return saveAll.then(mediaService.save(media))
                            .onErrorResume(org.springframework.dao.DataIntegrityViolationException.class,
                                    ex -> mediaService.findExisting(contentHash, resolvedFormat))
                            .map(AdminUploadController::toResponse);
                });
    }

    /** Media → 응답 DTO(기존 필드 + id/filename/format/sizeBytes/createdAt). */
    private static UploadResponse toResponse(Media m) {
        Map<String, String> variants = m.getVariants() == null
                ? Map.of() : new LinkedHashMap<>(m.getVariants().value());
        int width = m.getWidth() == null ? 0 : m.getWidth();
        int height = m.getHeight() == null ? 0 : m.getHeight();
        return new UploadResponse(m.getId(), m.getUrl(), variants, width, height, m.getAlt(),
                m.getOriginalFilename(), m.getFormat(), m.getSizeBytes(), m.getCreatedAt());
    }

    /** 해석된 포맷 = base variant 의 실제 확장자(webp/avif/jpg/png/gif). dedup 복합키의 format 컬럼값. */
    private static String baseExt(ProcessedImage processed) {
        ProcessedImage.Variant base = processed.variants().get(processed.base());
        return base == null ? "webp" : base.ext().toLowerCase(Locale.ROOT);
    }

    /** 원본 바이트 SHA-256 hex(소문자) — dedup 키(D1b). */
    private static String sha256Hex(byte[] bytes) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(Character.forDigit((b >> 4) & 0xF, 16));
                sb.append(Character.forDigit(b & 0xF, 16));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException ex) {
            // SHA-256 은 JDK 표준 — 도달 불가.
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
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

    /** 폼 필드/파트 값(있으면). */
    private Mono<String> readPart(Part part) {
        if (part instanceof FormFieldPart field) {
            return Mono.justOrEmpty(field.value());
        }
        if (part == null) {
            return Mono.empty();
        }
        return DataBufferUtils.join(part.content())
                .map(buf -> new String(toBytesAndRelease(buf), StandardCharsets.UTF_8));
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
