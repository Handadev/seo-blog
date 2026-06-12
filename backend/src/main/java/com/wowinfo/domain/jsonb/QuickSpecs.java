package com.wowinfo.domain.jsonb;

import java.util.List;

/** review_detail.quick_specs 카리어 (§6.3). */
public record QuickSpecs(List<QuickSpec> value) {
    public QuickSpecs {
        value = value == null ? List.of() : List.copyOf(value);
    }
    public static QuickSpecs empty() {
        return new QuickSpecs(List.of());
    }
}
