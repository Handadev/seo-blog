package com.wowinfo.domain.jsonb;

import java.util.List;

/**
 * category.layout JSONB 카리어 (M20.2) — 블록 배열.
 * <p>
 * {@link HomeLayout} 와 동형(같은 {@link HomeLayoutBlock} 요소)이지만, R2DBC 커스텀 컨버터는 런타임
 * 타입으로 매칭하므로 JSONB 필드마다 고유 카리어가 필요하다(같은 {@code List<HomeLayoutBlock>} 형태라도
 * 컨버터 충돌을 피하려면 별도 타입). 그래서 category 전용 카리어를 둔다.
 */
public record LayoutBlocks(List<HomeLayoutBlock> value) {
    public LayoutBlocks {
        value = value == null ? List.of() : List.copyOf(value);
    }
    public static LayoutBlocks empty() {
        return new LayoutBlocks(List.of());
    }
}
