package com.wowinfo.domain.jsonb;

import java.util.ArrayList;
import java.util.List;

/**
 * 문자열 배열 JSONB 필드용 카리어(pros/cons §6.2, category.sub_tags §6.8).
 * <p>
 * R2DBC 커스텀 컨버터는 런타임 타입으로 매칭하는데 {@code List<String>} 는 소거되어
 * 다른 List 필드와 충돌한다. 그래서 JSONB 필드마다 고유 카리어 타입을 둔다.
 * JSON 직렬화 시에는 내부 리스트만 노출되도록 컨버터에서 {@code value()} 를 사용한다.
 */
public record StringList(List<String> value) {

    public StringList {
        value = value == null ? List.of() : List.copyOf(value);
    }

    public static StringList of(String... items) {
        return new StringList(new ArrayList<>(List.of(items)));
    }

    public static StringList empty() {
        return new StringList(List.of());
    }
}
