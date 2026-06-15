package com.wowinfo.service.upload;

import com.sksamuel.scrimage.ImmutableImage;
import com.sksamuel.scrimage.ScaleMethod;
import com.sksamuel.scrimage.nio.GifWriter;
import com.sksamuel.scrimage.nio.ImageWriter;
import com.sksamuel.scrimage.nio.JpegWriter;
import com.sksamuel.scrimage.nio.PngWriter;
import com.sksamuel.scrimage.webp.WebpWriter;
import com.wowinfo.web.dto.upload.ProcessedImage;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 이미지 검증·변환 (T6.11, security-spec §7 처리순서 / api-spec §5.2).
 * <p>
 * {@link #process(byte[], long)} 가 전체 파이프라인을 수행한다:
 * <ol>
 *   <li>용량 검사(max-bytes 초과 → 413 PAYLOAD_TOO_LARGE)</li>
 *   <li>매직바이트·MIME 판별(허용 외 → 415 UNSUPPORTED_MEDIA_TYPE)</li>
 *   <li>애니메이션 GIF → 검증만 통과시키고 원본 보존(X-25, 재인코딩 생략)</li>
 *   <li>정적 이미지 디코드(여기서 EXIF 등 메타데이터는 픽셀만 취하므로 자연 제거됨)</li>
 *   <li>해상도 상한 검사(장축 초과 → 422 VALIDATION_FAILED, 디코딩 폭탄 방지)</li>
 *   <li>포맷별 동기 변환 + 다중 사이즈(thumb 400 / body 800 / large 1600, 업스케일 안 함)</li>
 * </ol>
 * 변환 포맷은 {@link TargetFormat} 으로 분기한다(M11.1): {@code WEBP}=네이티브 cwebp, {@code AVIF}=
 * 네이티브 avifenc({@link AvifEncoder}), {@code ORIGINAL}=원본 포맷 유지(리사이즈 없이 1건)하되 같은 포맷으로
 * 재인코딩해 메타데이터 제거(애니메이션 GIF 는 위 3)에서 passthrough). 업로드 요청의 {@code format=auto} 는
 * 컨트롤러가 사이트 기본값으로 해석해 구체값으로 넘긴다.
 * 블로킹 디코드/인코드(ImageIO + 네이티브 cwebp/avifenc)는 호출측이 {@code boundedElastic} 스케줄러에서 실행한다.
 */
@Service
public class ImageProcessingService {

    private static final Logger log = LoggerFactory.getLogger(ImageProcessingService.class);

    /** 변환 대상 포맷(M11.1) — 컨트롤러에서 'auto' 가 WEBP/AVIF 로 해석된 뒤 구체값으로만 전달된다. */
    public enum TargetFormat {
        /** 네이티브 cwebp(WebpWriter) 다중 사이즈. */
        WEBP,
        /** 네이티브 avifenc 다중 사이즈. */
        AVIF,
        /** 재인코딩·리사이즈 없이 원본 바이트 1건 보존(애니메이션 GIF 경로와 동일). */
        ORIGINAL
    }

    /** 다중 사이즈 장축 상한(px) — 응답 variants 키와 1:1. body 가 기본(base). */
    static final int THUMB = 400;
    static final int BODY = 800;
    static final int LARGE = 1600;

    /**
     * 해상도 상한(장축 px) — 초대형 디코딩 폭탄 방지(security-spec §7). 정상 사진(예: 6000x4000)은 통과하되
     * 비정상적으로 큰 픽셀 차원을 거른다.
     */
    private static final int MAX_DIMENSION = 12000;

    /**
     * 메가픽셀 상한(폭×높이) — 선형 장축 가드(MAX_DIMENSION)를 통과하더라도 총 픽셀이 과대하면 디코드 작업셋이
     * 폭증한다(예: 12000×12000 PNG ≈ 576MB RGBA). avifenc 에 넘기기 전 디코드 직후 거른다(security-spec §7).
     */
    private static final long MAX_MEGAPIXELS = 40_000_000L;

    /** WebP 품질(0~100). 본문 이미지 기준 시각 품질·용량 균형. */
    private static final int WEBP_Q = 80;

    /** ORIGINAL 재인코딩용 JPEG 품질(0~100) — 메타데이터 제거 목적의 재인코딩이라 시각 손실 최소화. */
    private static final int JPEG_Q = 85;

    private final long maxBytes;
    private final WebpWriter webpWriter;
    private final AvifEncoder avifEncoder;

    public ImageProcessingService(@Value("${app.upload.max-bytes:10485760}") long maxBytes,
                                  AvifEncoder avifEncoder) {
        this.maxBytes = maxBytes;
        this.avifEncoder = avifEncoder;
        this.webpWriter = WebpWriter.DEFAULT.withQ(WEBP_Q);
    }

    /**
     * 전체 파이프라인 실행(WebP — 기존 시그니처 보존). 블로킹.
     *
     * @param bytes      업로드 원본 바이트
     * @param declaredSize 멀티파트가 보고한 크기(헤더 기반 사전 거부용, ≤0 이면 bytes.length 사용)
     * @return 변환 결과(variants + base + 크기)
     * @throws ApiException 413/415/422 매핑
     */
    public ProcessedImage process(byte[] bytes, long declaredSize) {
        return process(bytes, declaredSize, TargetFormat.WEBP);
    }

    /**
     * 전체 파이프라인 실행(포맷 분기, M11.1). 블로킹 — 호출측이 적절한 스케줄러에서 실행할 것.
     * <p>
     * 검증(용량·매직바이트·EXIF 제거·해상도 폭탄)·다중 사이즈 로직은 포맷과 무관하게 공통이며,
     * 인코딩 단계만 {@code target} 으로 분기한다. {@code ORIGINAL} 은 정적 이미지여도 재인코딩·리사이즈
     * 없이 원본 1건을 보존한다(애니메이션 GIF 경로와 동일). 애니메이션 GIF 는 target 과 무관하게 항상 원본 보존.
     *
     * @param target 변환 대상 포맷(WEBP/AVIF/ORIGINAL) — 'auto' 는 컨트롤러에서 이미 구체값으로 해석됨
     */
    public ProcessedImage process(byte[] bytes, long declaredSize, TargetFormat target) {
        // 1) 용량 — 선언 크기 또는 실제 바이트 길이 중 큰 값으로 판단(헤더 위조 방어).
        long effectiveSize = Math.max(declaredSize, bytes == null ? 0 : bytes.length);
        if (bytes == null || bytes.length == 0) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "빈 파일은 업로드할 수 없습니다.");
        }
        if (effectiveSize > maxBytes) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE,
                    "허용 용량(" + maxBytes + " bytes)을 초과했습니다.");
        }

        // 2) 매직바이트·MIME — 확장자 불신, 실제 시그니처로만 판별.
        ImageType type = ImageType.detect(bytes);
        if (type == null) {
            throw new ApiException(ErrorCode.UNSUPPORTED_MEDIA_TYPE,
                    "jpg/png/webp/gif 이미지만 업로드할 수 있습니다.");
        }

        // 3) 애니메이션 GIF — 재인코딩 생략·원본 서빙(X-25). 검증(용량·매직바이트)은 이미 통과.
        if (ImageType.isAnimatedGif(bytes)) {
            int[] dim = readGifDimensions(bytes);
            return ProcessedImage.builder()
                    .variant("original", "gif", bytes)
                    .base("original")
                    .dimensions(dim[0], dim[1])
                    .build();
        }

        // 4) 정적 이미지 디코드 — 픽셀만 취해 EXIF/GPS 등 메타데이터 자연 제거(security-spec §7).
        ImmutableImage image;
        try {
            image = ImmutableImage.loader().fromBytes(bytes);
        } catch (IOException | RuntimeException ex) {
            log.warn("이미지 디코드 실패(손상/위장 추정): type={}", type, ex);
            throw new ApiException(ErrorCode.UNSUPPORTED_MEDIA_TYPE, "이미지를 해석할 수 없습니다.");
        }

        // 5) 해상도 상한 — 디코딩 폭탄 방지. 장축(선형) + 총 메가픽셀(작업셋) 두 가드.
        if (image.width > MAX_DIMENSION || image.height > MAX_DIMENSION) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "해상도 상한(" + MAX_DIMENSION + "px)을 초과했습니다.");
        }
        if ((long) image.width * image.height > MAX_MEGAPIXELS) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "해상도가 너무 큽니다.");
        }

        // 6) ORIGINAL — 원본 "포맷"은 유지(webp/avif 변환 안 함)하되, 디코드된 픽셀을 같은 포맷으로 재인코딩해
        //    EXIF/GPS 등 메타데이터를 제거한다(공개 블로그 프라이버시, security-spec §7). 리사이즈는 하지 않는다.
        //    애니메이션 GIF 는 위 3)에서 이미 passthrough 로 분기됨(재인코딩 시 프레임 손실 — 원본 보존이 우선).
        if (target == TargetFormat.ORIGINAL) {
            return ProcessedImage.builder()
                    .variant("original", type.ext(), reencodeSameFormat(image, type))
                    .base("original")
                    .dimensions(image.width, image.height)
                    .build();
        }

        // 7) 포맷별 동기 변환 + 다중 사이즈. 원본보다 큰 사이즈로는 업스케일하지 않는다(bound 가 축소만 수행).
        return encodeVariants(image, target);
    }

    /** body 를 base 로 한 thumb/body/large 변환본 생성(WEBP/AVIF 분기). */
    private ProcessedImage encodeVariants(ImmutableImage image, TargetFormat target) {
        Map<String, Integer> targets = new LinkedHashMap<>();
        targets.put("thumb", THUMB);
        targets.put("body", BODY);
        targets.put("large", LARGE);

        String ext = target == TargetFormat.AVIF ? "avif" : "webp";
        ProcessedImage.Builder builder = ProcessedImage.builder().base("body");
        targets.forEach((name, max) -> {
            ImmutableImage scaled = boundDown(image, max);
            byte[] encoded = target == TargetFormat.AVIF ? avifEncoder.encode(scaled) : toWebp(scaled);
            builder.variant(name, ext, encoded);
            if ("body".equals(name)) {
                builder.dimensions(scaled.width, scaled.height);
            }
        });
        return builder.build();
    }

    /** 장축 max 이하로 축소(비율 유지). 이미 작으면 원본 크기 유지(업스케일 금지). */
    private ImmutableImage boundDown(ImmutableImage image, int max) {
        if (image.width <= max && image.height <= max) {
            return image;
        }
        return image.bound(max, max, ScaleMethod.Progressive);
    }

    /** 네이티브 cwebp 로 WebP 인코딩(블로킹). */
    private byte[] toWebp(ImmutableImage image) {
        try {
            return image.bytes(webpWriter);
        } catch (IOException ex) {
            log.error("WebP 인코딩 실패", ex);
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "이미지 변환에 실패했습니다.");
        }
    }

    /**
     * ORIGINAL 분기 — 디코드된 픽셀을 감지된 원본 포맷 그대로 재인코딩한다(메타데이터 제거). writer 는 픽셀만 쓰므로
     * EXIF/GPS 가 결과물에 남지 않는다. JPEG 는 손실 압축이라 품질 {@link #JPEG_Q} 로 재인코딩, 나머지는 무손실.
     * (정적 GIF 만 여기 도달 — 애니메이션 GIF 는 상위에서 passthrough.)
     */
    private byte[] reencodeSameFormat(ImmutableImage image, ImageType type) {
        ImageWriter writer = switch (type) {
            case JPEG -> JpegWriter.compression(JPEG_Q);
            case PNG -> PngWriter.NoCompression;
            case WEBP -> webpWriter;
            case GIF -> GifWriter.Default;
        };
        try {
            return image.bytes(writer);
        } catch (IOException ex) {
            log.error("원본 포맷 재인코딩 실패 — type={}", type, ex);
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "이미지 변환에 실패했습니다.");
        }
    }

    /** GIF 헤더(Logical Screen Descriptor)에서 캔버스 크기 읽기(LE, 6~9바이트). */
    private static int[] readGifDimensions(byte[] b) {
        if (b.length < 10) {
            return new int[]{0, 0};
        }
        int w = (b[6] & 0xFF) | ((b[7] & 0xFF) << 8);
        int h = (b[8] & 0xFF) | ((b[9] & 0xFF) << 8);
        return new int[]{w, h};
    }
}
