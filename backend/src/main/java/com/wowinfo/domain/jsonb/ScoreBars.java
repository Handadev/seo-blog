package com.wowinfo.domain.jsonb;

import java.util.List;

/** review_detail.score_bars 카리어 (§6.1). 고유 타입으로 JSONB 컨버터 매칭. */
public record ScoreBars(List<ScoreBar> value) {
    public ScoreBars {
        value = value == null ? List.of() : List.copyOf(value);
    }
    public static ScoreBars empty() {
        return new ScoreBars(List.of());
    }
}
