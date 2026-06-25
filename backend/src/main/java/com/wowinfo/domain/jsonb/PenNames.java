package com.wowinfo.domain.jsonb;

import java.util.ArrayList;
import java.util.List;

/**
 * admin_user.pen_names JSONB 배열 카리어(M25).
 * <p>
 * R2DBC 커스텀 컨버터는 런타임 타입으로 매칭하므로 {@code List<String>} 은 타입 소거로 충돌한다.
 * {@link StringList} 와 구조는 동일하지만 컨버터 레지스트리 충돌 방지를 위해 독립 타입으로 분리한다
 * (category.sub_tags·review_detail.pros/cons 와 동일 패턴).
 */
public record PenNames(List<String> value) {

    public PenNames {
        value = value == null ? List.of() : List.copyOf(value);
    }

    public static PenNames of(String... items) {
        return new PenNames(new ArrayList<>(List.of(items)));
    }

    public static PenNames empty() {
        return new PenNames(List.of());
    }
}
