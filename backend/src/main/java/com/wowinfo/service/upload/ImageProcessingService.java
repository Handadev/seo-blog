package com.wowinfo.service.upload;

import com.sksamuel.scrimage.ImmutableImage;
import com.sksamuel.scrimage.ScaleMethod;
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
 *   <li>WebP 동기 변환 + 다중 사이즈(thumb 400 / body 800 / large 1600, 업스케일 안 함)</li>
 * </ol>
 * 블로킹 디코드/인코드(ImageIO + 네이티브 cwebp)는 호출측이 {@code boundedElastic} 스케줄러에서 실행한다.
 */
@Service
public class ImageProcessingService {

    private static final Logger log = LoggerFactory.getLogger(ImageProcessingService.class);

    /** 다중 사이즈 장축 상한(px) — 응답 variants 키와 1:1. body 가 기본(base). */
    static final int THUMB = 400;
    static final int BODY = 800;
    static final int LARGE = 1600;

    /**
     * 해상도 상한(장축 px) — 초대형 디코딩 폭탄 방지(security-spec §7). 정상 사진(예: 6000x4000)은 통과하되
     * 비정상적으로 큰 픽셀 차원을 거른다.
     */
    private static final int MAX_DIMENSION = 12000;

    /** WebP 품질(0~100). 본문 이미지 기준 시각 품질·용량 균형. */
    private static final int WEBP_Q = 80;

    private final long maxBytes;
    private final WebpWriter webpWriter;

    public ImageProcessingService(@Value("${app.upload.max-bytes:10485760}") long maxBytes) {
        this.maxBytes = maxBytes;
        this.webpWriter = WebpWriter.DEFAULT.withQ(WEBP_Q);
    }

    /**
     * 전체 파이프라인 실행. 블로킹 — 호출측이 적절한 스케줄러에서 실행할 것.
     *
     * @param bytes      업로드 원본 바이트
     * @param declaredSize 멀티파트가 보고한 크기(헤더 기반 사전 거부용, ≤0 이면 bytes.length 사용)
     * @return 변환 결과(variants + base + 크기)
     * @throws ApiException 413/415/422 매핑
     */
    public ProcessedImage process(byte[] bytes, long declaredSize) {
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

        // 5) 해상도 상한 — 디코딩 폭탄 방지.
        if (image.width > MAX_DIMENSION || image.height > MAX_DIMENSION) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "해상도 상한(" + MAX_DIMENSION + "px)을 초과했습니다.");
        }

        // 6) WebP 동기 변환 + 다중 사이즈. 원본보다 큰 사이즈로는 업스케일하지 않는다(bound 가 축소만 수행).
        return encodeVariants(image);
    }

    /** body 를 base 로 한 thumb/body/large WebP 변환본 생성. */
    private ProcessedImage encodeVariants(ImmutableImage image) {
        Map<String, Integer> targets = new LinkedHashMap<>();
        targets.put("thumb", THUMB);
        targets.put("body", BODY);
        targets.put("large", LARGE);

        ProcessedImage.Builder builder = ProcessedImage.builder().base("body");
        targets.forEach((name, max) -> {
            ImmutableImage scaled = boundDown(image, max);
            byte[] webp = toWebp(scaled);
            builder.variant(name, "webp", webp);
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
