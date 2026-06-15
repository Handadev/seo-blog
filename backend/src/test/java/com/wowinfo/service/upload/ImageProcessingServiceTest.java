package com.wowinfo.service.upload;

import com.wowinfo.service.upload.ImageProcessingService.TargetFormat;
import com.wowinfo.web.dto.upload.ProcessedImage;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.metadata.IIOMetadata;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

/**
 * 이미지 처리 파이프라인 단위테스트 (T6.11) — 위장 확장자 차단·EXIF GPS 제거·애니GIF 원본보존·WebP 변환.
 * <p>
 * WebP 인코딩은 scrimage-webp 번들 네이티브 바이너리(cwebp)를 spawn 한다 — mac/linux 에서 동작. 디코드는
 * 픽셀만 취하므로 EXIF 가 결과물에 남지 않음을 바이트 스캔으로 검증한다.
 */
class ImageProcessingServiceTest {

    private final AvifEncoder avifEncoder = new AvifEncoder("avifenc", 63, 6);
    private final ImageProcessingService service = new ImageProcessingService(10 * 1024 * 1024, avifEncoder);

    @Test
    void 위장_확장자_php는_415() {
        byte[] fake = "<?php echo 1; ?>".getBytes(StandardCharsets.US_ASCII);
        ApiException ex = catchThrowableOfType(ApiException.class, () -> service.process(fake, fake.length));
        assertThat(ex.getCode()).isEqualTo(ErrorCode.UNSUPPORTED_MEDIA_TYPE);
    }

    @Test
    void 용량_초과는_413() {
        byte[] big = new byte[1024];
        ApiException ex = catchThrowableOfType(ApiException.class,
                () -> service.process(big, 20L * 1024 * 1024)); // 선언 크기 20MB > 10MB
        assertThat(ex.getCode()).isEqualTo(ErrorCode.PAYLOAD_TOO_LARGE);
    }

    @Test
    void 빈_파일은_422() {
        assertThatThrownBy(() -> service.process(new byte[0], 0))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);
    }

    @Test
    void 일반_PNG는_WebP_다중사이즈로_변환() throws Exception {
        byte[] png = png(1200, 600);
        ProcessedImage result = service.process(png, png.length);

        assertThat(result.base()).isEqualTo("body");
        assertThat(result.variants().keySet()).containsExactly("thumb", "body", "large");
        // 모든 variant 가 WebP 시그니처(RIFF....WEBP).
        result.variants().forEach((name, v) -> {
            assertThat(v.ext()).isEqualTo("webp");
            assertThat(ImageType.detect(v.bytes())).isEqualTo(ImageType.WEBP);
        });
        // body 는 장축 800 으로 축소(1200 → 800), 비율 유지(800x400).
        assertThat(result.width()).isEqualTo(800);
        assertThat(result.height()).isEqualTo(400);
    }

    @Test
    void 작은_이미지는_업스케일하지_않음() throws Exception {
        byte[] png = png(300, 200); // thumb/body/large 모두 원본보다 큼 → 원본 크기 유지
        ProcessedImage result = service.process(png, png.length);
        assertThat(result.width()).isEqualTo(300);
        assertThat(result.height()).isEqualTo(200);
    }

    @Test
    void EXIF_GPS_메타데이터는_변환본에서_제거() throws Exception {
        byte[] jpegWithGps = jpegWithGpsExif(400, 300);
        // 원본에는 GPS 마커가 있다(테스트 픽스처 sanity).
        assertThat(containsAscii(jpegWithGps, "GPS_TEST_MARKER")).isTrue();

        ProcessedImage result = service.process(jpegWithGps, jpegWithGps.length);
        // 변환본(WebP)에는 GPS 마커가 남지 않는다(디코드가 픽셀만 취함).
        result.variants().forEach((name, v) ->
                assertThat(containsAscii(v.bytes(), "GPS_TEST_MARKER")).isFalse());
    }

    @Test
    void 애니메이션_GIF는_원본_보존_재인코딩_생략() {
        byte[] gif = animatedGif();
        ProcessedImage result = service.process(gif, gif.length);

        assertThat(result.base()).isEqualTo("original");
        assertThat(result.variants()).hasSize(1);
        ProcessedImage.Variant original = result.variants().get("original");
        assertThat(original.ext()).isEqualTo("gif");
        // 원본 바이트 그대로(재인코딩 안 함).
        assertThat(original.bytes()).isEqualTo(gif);
    }

    // ── M11.1 포맷 분기 ─────────────────────────────────────

    @Test
    void ORIGINAL은_포맷_유지하고_리사이즈_없이_1건() throws Exception {
        byte[] png = png(1200, 600);
        ProcessedImage result = service.process(png, png.length, TargetFormat.ORIGINAL);

        assertThat(result.base()).isEqualTo("original");
        assertThat(result.variants()).hasSize(1);
        ProcessedImage.Variant original = result.variants().get("original");
        assertThat(original.ext()).isEqualTo("png");          // 원본 포맷 유지
        // 같은 포맷으로 재인코딩(메타 제거) — 여전히 PNG 시그니처, 리사이즈는 안 함(원본 크기 유지).
        assertThat(ImageType.detect(original.bytes())).isEqualTo(ImageType.PNG);
        assertThat(result.width()).isEqualTo(1200);
        assertThat(result.height()).isEqualTo(600);
    }

    /** B4: ORIGINAL 도 디코드→재인코딩이라 EXIF/GPS 메타가 결과물에서 제거되어야 한다(프라이버시). */
    @Test
    void ORIGINAL도_EXIF_GPS_메타데이터_제거() throws Exception {
        byte[] jpegWithGps = jpegWithGpsExif(400, 300);
        assertThat(containsAscii(jpegWithGps, "GPS_TEST_MARKER")).isTrue(); // 픽스처 sanity

        ProcessedImage result = service.process(jpegWithGps, jpegWithGps.length, TargetFormat.ORIGINAL);
        ProcessedImage.Variant original = result.variants().get("original");
        assertThat(original.ext()).isEqualTo("jpg");                       // 원본 포맷(JPEG) 유지
        assertThat(ImageType.detect(original.bytes())).isEqualTo(ImageType.JPEG);
        // 재인코딩되어 원본 바이트와 다르고, GPS 마커가 남지 않는다.
        assertThat(original.bytes()).isNotEqualTo(jpegWithGps);
        assertThat(containsAscii(original.bytes(), "GPS_TEST_MARKER")).isFalse();
    }

    /** B5(2): 애니메이션 GIF 는 target=AVIF 여도 passthrough(원본 보존·ext gif). */
    @Test
    void 애니메이션_GIF는_target_AVIF여도_원본_보존() {
        byte[] gif = animatedGif();
        ProcessedImage result = service.process(gif, gif.length, TargetFormat.AVIF);

        assertThat(result.base()).isEqualTo("original");
        assertThat(result.variants()).hasSize(1);
        ProcessedImage.Variant original = result.variants().get("original");
        assertThat(original.ext()).isEqualTo("gif");
        assertThat(original.bytes()).isEqualTo(gif); // 재인코딩 없이 원본 그대로
    }

    /** B3: 장축 가드는 통과해도 총 메가픽셀 초과면 422(디코드 작업셋 폭탄 방지). */
    @Test
    void 메가픽셀_초과는_422() throws Exception {
        // 7000x7000 = 49M px > 40M, 장축 7000 < MAX_DIMENSION(12000) — 메가픽셀 가드로만 걸린다.
        byte[] png = png(7000, 7000);
        ApiException ex = catchThrowableOfType(ApiException.class,
                () -> service.process(png, png.length, TargetFormat.WEBP));
        assertThat(ex.getCode()).isEqualTo(ErrorCode.VALIDATION_FAILED);
    }

    /** avifenc 바이너리가 없으면 skip(게이팅) — 있으면 AVIF 매직바이트('ftyp...avif')를 확인. */
    @Test
    void AVIF는_다중사이즈로_변환() throws Exception {
        Assumptions.assumeTrue(avifencAvailable(), "avifenc 미설치 — AVIF 변환 테스트 skip");
        byte[] png = png(1200, 600);
        ProcessedImage result = service.process(png, png.length, TargetFormat.AVIF);

        assertThat(result.base()).isEqualTo("body");
        assertThat(result.variants().keySet()).containsExactly("thumb", "body", "large");
        result.variants().forEach((name, v) -> {
            assertThat(v.ext()).isEqualTo("avif");
            // AVIF == ISOBMFF: 'ftyp' 박스(4~7바이트) + 브랜드에 "avif" 포함.
            assertThat(new String(v.bytes(), 4, 4, StandardCharsets.US_ASCII)).isEqualTo("ftyp");
            assertThat(containsAscii(java.util.Arrays.copyOf(v.bytes(), 64), "avif")).isTrue();
        });
        assertThat(result.width()).isEqualTo(800);
        assertThat(result.height()).isEqualTo(400);
    }

    private static boolean avifencAvailable() {
        try {
            Process p = new ProcessBuilder("avifenc", "--version").redirectErrorStream(true).start();
            return p.waitFor(10, java.util.concurrent.TimeUnit.SECONDS) && p.exitValue() == 0;
        } catch (Exception e) {
            return false;
        }
    }

    // ── 픽스처 ──────────────────────────────────────────────

    private static byte[] png(int w, int h) throws Exception {
        BufferedImage img = solid(w, h);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    private static BufferedImage solid(int w, int h) {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(new Color(40, 120, 200));
        g.fillRect(0, 0, w, h);
        g.dispose();
        return img;
    }

    /**
     * GPS 식별 문자열을 EXIF APP1 세그먼트에 심은 JPEG. 표준 EXIF 파서가 아니라 바이트 스캔으로 검증하므로,
     * APP1 마커(FF E1) 안에 "GPS_TEST_MARKER" 를 포함시켜 디코드 후 사라지는지만 본다.
     */
    private static byte[] jpegWithGpsExif(int w, int h) throws Exception {
        // 먼저 평범한 JPEG 인코딩.
        BufferedImage img = solid(w, h);
        ByteArrayOutputStream baseOut = new ByteArrayOutputStream();
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpeg");
        ImageWriter writer = writers.next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        try (MemoryCacheImageOutputStream ios = new MemoryCacheImageOutputStream(baseOut)) {
            writer.setOutput(ios);
            IIOMetadata md = writer.getDefaultImageMetadata(
                    javax.imageio.ImageTypeSpecifier.createFromRenderedImage(img), param);
            writer.write(null, new IIOImage(img, null, md), param);
        }
        writer.dispose();
        byte[] base = baseOut.toByteArray();

        // SOI(FF D8) 직후에 APP1(FF E1) 세그먼트를 삽입: 길이(2바이트) + payload("GPS_TEST_MARKER").
        byte[] payload = ("Exif\0\0GPS_TEST_MARKER").getBytes(StandardCharsets.US_ASCII);
        int segLen = payload.length + 2; // 길이 필드 포함
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(base[0]); // FF
        out.write(base[1]); // D8 (SOI)
        out.write(0xFF);
        out.write(0xE1);    // APP1
        out.write((segLen >> 8) & 0xFF);
        out.write(segLen & 0xFF);
        out.write(payload);
        out.write(base, 2, base.length - 2); // 나머지 원본
        return out.toByteArray();
    }

    /** ImageType 테스트와 동일한 최소 애니메이션 GIF(GCE 2개). */
    private static byte[] animatedGif() {
        return new byte[]{
                'G', 'I', 'F', '8', '9', 'a',
                0x02, 0x00, 0x02, 0x00, (byte) 0xF0, 0x00, 0x00,
                0x21, (byte) 0xF9, 0x04, 0x00, 0x00, 0x00, 0x00,
                0x21, (byte) 0xF9, 0x04, 0x00, 0x0A, 0x00, 0x00,
                0x3B
        };
    }

    private static boolean containsAscii(byte[] haystack, String needle) {
        byte[] n = needle.getBytes(StandardCharsets.US_ASCII);
        outer:
        for (int i = 0; i + n.length <= haystack.length; i++) {
            for (int j = 0; j < n.length; j++) {
                if (haystack[i + j] != n[j]) {
                    continue outer;
                }
            }
            return true;
        }
        return false;
    }
}
