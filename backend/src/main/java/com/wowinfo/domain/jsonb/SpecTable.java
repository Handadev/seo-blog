package com.wowinfo.domain.jsonb;

import java.util.List;

/** review_detail.spec_table 카리어 (§6.4) — 그룹 2단 구조. */
public record SpecTable(List<SpecGroup> value) {
    public SpecTable {
        value = value == null ? List.of() : List.copyOf(value);
    }
    public static SpecTable empty() {
        return new SpecTable(List.of());
    }
}
