package com.wowinfo.service.upload;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 매직바이트 포맷 판별 단위테스트 (security-spec §7) — 위장 확장자 차단·애니메이션 GIF 구분.
 */
class ImageTypeTest {

    @Test
    void php_위장_파일은_확장자가_jpg여도_null() {
        // .jpg 로 위장한 PHP 웹셸 — JPEG 시그니처(FF D8 FF)가 없어 매직바이트 판별이 거른다.
        byte[] fake = "<?php system($_GET['c']); ?>".getBytes(StandardCharsets.US_ASCII);
        assertThat(ImageType.detect(fake)).isNull();
    }

    @Test
    void jpeg_시그니처_판별() {
        byte[] jpeg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10};
        assertThat(ImageType.detect(jpeg)).isEqualTo(ImageType.JPEG);
    }

    @Test
    void png_시그니처_판별() {
        byte[] png = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00};
        assertThat(ImageType.detect(png)).isEqualTo(ImageType.PNG);
    }

    @Test
    void webp_시그니처_판별() {
        byte[] webp = {'R', 'I', 'F', 'F', 0x00, 0x00, 0x00, 0x00, 'W', 'E', 'B', 'P', 0x00};
        assertThat(ImageType.detect(webp)).isEqualTo(ImageType.WEBP);
    }

    @Test
    void 정적_GIF는_애니메이션이_아님() {
        // GIF89a + Logical Screen Descriptor(7바이트), Graphic Control Extension 0~1개.
        byte[] gif = staticGif();
        assertThat(ImageType.detect(gif)).isEqualTo(ImageType.GIF);
        assertThat(ImageType.isAnimatedGif(gif)).isFalse();
    }

    @Test
    void GCE_2개_이상이면_애니메이션_GIF() {
        byte[] gif = animatedGif();
        assertThat(ImageType.detect(gif)).isEqualTo(ImageType.GIF);
        assertThat(ImageType.isAnimatedGif(gif)).isTrue();
    }

    /** GIF89a 헤더 + 화면크기(2x2) + GCE 1개. */
    private static byte[] staticGif() {
        return new byte[]{
                'G', 'I', 'F', '8', '9', 'a',          // 시그니처
                0x02, 0x00, 0x02, 0x00, (byte) 0xF0, 0x00, 0x00, // LSD(w=2,h=2)
                0x21, (byte) 0xF9, 0x04, 0x00, 0x00, 0x00, 0x00, // GCE #1
                0x3B                                    // trailer
        };
    }

    /** GCE 2개 → 다중 프레임. */
    private static byte[] animatedGif() {
        return new byte[]{
                'G', 'I', 'F', '8', '9', 'a',
                0x02, 0x00, 0x02, 0x00, (byte) 0xF0, 0x00, 0x00,
                0x21, (byte) 0xF9, 0x04, 0x00, 0x00, 0x00, 0x00, // GCE #1
                0x21, (byte) 0xF9, 0x04, 0x00, 0x0A, 0x00, 0x00, // GCE #2
                0x3B
        };
    }
}
