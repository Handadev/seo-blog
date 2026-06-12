package com.wowinfo.domain.jsonb;

import java.util.List;

/** site_setting[home_layout] 카리어 (§6.6) — 블록 배열. */
public record HomeLayout(List<HomeLayoutBlock> value) {
    public HomeLayout {
        value = value == null ? List.of() : List.copyOf(value);
    }
    public static HomeLayout empty() {
        return new HomeLayout(List.of());
    }
}
