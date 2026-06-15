package com.wowinfo.domain.jsonb;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 문자열 키-값 맵 JSONB 필드용 카리어(media.variants — 사이즈명→URL, M13).
 * <p>
 * R2DBC 커스텀 컨버터는 런타임 타입으로 매칭하는데 {@code Map<String,String>} 는 소거되어
 * 다른 Map 필드와 충돌할 수 있다. 그래서 JSONB 필드마다 고유 카리어 타입을 둔다(StringList 패턴).
 * 삽입 순서를 보존(LinkedHashMap)해 thumb/body/large 직렬화 순서를 유지한다.
 */
public record UrlMap(Map<String, String> value) {

    public UrlMap {
        value = value == null ? Map.of() : new LinkedHashMap<>(value);
    }

    public static UrlMap empty() {
        return new UrlMap(Map.of());
    }
}
