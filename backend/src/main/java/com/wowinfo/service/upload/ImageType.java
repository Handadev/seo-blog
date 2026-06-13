package com.wowinfo.service.upload;

import java.util.Arrays;

/**
 * 허용 이미지 포맷 + 매직바이트 시그니처 (security-spec §7) — 확장자/선언 MIME 를 불신하고 실제 바이트로 판별.
 * <p>
 * jpg/png/webp/gif 만 허용한다. {@link #detect(byte[])} 는 선행 바이트 시그니처로 포맷을 추정하며, 매칭되는
 * 포맷이 없으면 null(→ 415 UNSUPPORTED_MEDIA_TYPE). GIF 는 추가로 {@link #isAnimatedGif(byte[])} 로
 * 애니메이션 여부를 구분해 재인코딩을 생략하고 원본을 서빙한다(X-25).
 */
public enum ImageType {

    JPEG("image/jpeg", "jpg"),
    PNG("image/png", "png"),
    WEBP("image/webp", "webp"),
    GIF("image/gif", "gif");

    private final String mime;
    private final String ext;

    ImageType(String mime, String ext) {
        this.mime = mime;
        this.ext = ext;
    }

    public String mime() {
        return mime;
    }

    public String ext() {
        return ext;
    }

    /**
     * 선행 매직바이트로 포맷 판별 (확장자/선언 MIME 무시). 위장 확장자(php→.jpg)는 시그니처가 맞지 않아 null.
     * <ul>
     *   <li>JPEG: {@code FF D8 FF}</li>
     *   <li>PNG: {@code 89 50 4E 47 0D 0A 1A 0A}</li>
     *   <li>GIF: {@code "GIF87a"} / {@code "GIF89a"}</li>
     *   <li>WebP: {@code "RIFF" ....  "WEBP"}(0~3=RIFF, 8~11=WEBP)</li>
     * </ul>
     */
    public static ImageType detect(byte[] b) {
        if (b == null) {
            return null;
        }
        if (startsWith(b, 0xFF, 0xD8, 0xFF)) {
            return JPEG;
        }
        if (startsWith(b, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) {
            return PNG;
        }
        if (startsWith(b, 0x47, 0x49, 0x46, 0x38, 0x37, 0x61)       // GIF87a
                || startsWith(b, 0x47, 0x49, 0x46, 0x38, 0x39, 0x61)) { // GIF89a
            return GIF;
        }
        if (b.length >= 12
                && startsWith(b, 0x52, 0x49, 0x46, 0x46)            // "RIFF"
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return WEBP;
        }
        return null;
    }

    /**
     * 애니메이션 GIF 판별 — GIF 스트림에 Graphic Control Extension({@code 21 F9 04})이 2개 이상이면
     * 다중 프레임(애니메이션)으로 본다. 단일 프레임 GIF 는 정적이라 WebP 변환 대상이다.
     */
    public static boolean isAnimatedGif(byte[] b) {
        if (detect(b) != GIF) {
            return false;
        }
        int frames = 0;
        for (int i = 0; i + 2 < b.length; i++) {
            if ((b[i] & 0xFF) == 0x21 && (b[i + 1] & 0xFF) == 0xF9 && (b[i + 2] & 0xFF) == 0x04) {
                frames++;
                if (frames >= 2) {
                    return true;
                }
            }
        }
        return false;
    }

    private static boolean startsWith(byte[] b, int... sig) {
        if (b.length < sig.length) {
            return false;
        }
        return Arrays.equals(b, 0, sig.length, toBytes(sig), 0, sig.length);
    }

    private static byte[] toBytes(int... sig) {
        byte[] out = new byte[sig.length];
        for (int i = 0; i < sig.length; i++) {
            out[i] = (byte) sig[i];
        }
        return out;
    }
}
