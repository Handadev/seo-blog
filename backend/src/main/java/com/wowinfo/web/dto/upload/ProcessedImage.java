package com.wowinfo.web.dto.upload;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 이미지 처리 결과 (T6.11) — 저장 직전의 변환된 바이트 묶음.
 * <p>
 * {@code variants} 는 사이즈 이름(thumb/body/large 또는 original)별 바이트+확장자를 담고, {@code base} 가
 * 응답의 기본 url 이 되는 사이즈 이름이다. {@code width}/{@code height} 는 base 변환본의 픽셀 크기.
 * 애니메이션 GIF 는 원본 1건만 담기고 base="original", ext="gif" 가 된다(X-25 원본 서빙).
 *
 * @param variants 사이즈명 → (확장자, 바이트). 삽입 순서 보존(LinkedHashMap)
 * @param base     응답 기본 url 로 쓸 사이즈명
 * @param width    base 변환본 너비(px)
 * @param height   base 변환본 높이(px)
 */
public record ProcessedImage(
        Map<String, Variant> variants,
        String base,
        int width,
        int height
) {
    /** 사이즈별 산출물 — 확장자(webp/gif/...)와 인코딩된 바이트. */
    public record Variant(String ext, byte[] bytes) {
    }

    public static Builder builder() {
        return new Builder();
    }

    /** 삽입 순서를 보존하며 variant 를 모으는 빌더. */
    public static final class Builder {
        private final Map<String, Variant> variants = new LinkedHashMap<>();
        private String base;
        private int width;
        private int height;

        public Builder variant(String name, String ext, byte[] bytes) {
            variants.put(name, new Variant(ext, bytes));
            return this;
        }

        public Builder base(String base) {
            this.base = base;
            return this;
        }

        public Builder dimensions(int width, int height) {
            this.width = width;
            this.height = height;
            return this;
        }

        public ProcessedImage build() {
            return new ProcessedImage(variants, base, width, height);
        }
    }
}
