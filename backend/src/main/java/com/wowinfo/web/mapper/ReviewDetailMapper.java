package com.wowinfo.web.mapper;

import com.wowinfo.domain.ReviewDetail;
import com.wowinfo.domain.jsonb.QuickSpec;
import com.wowinfo.domain.jsonb.QuickSpecs;
import com.wowinfo.domain.jsonb.ScoreBar;
import com.wowinfo.domain.jsonb.ScoreBars;
import com.wowinfo.domain.jsonb.SpecGroup;
import com.wowinfo.domain.jsonb.SpecTable;
import com.wowinfo.domain.jsonb.StringList;
import com.wowinfo.web.dto.ReviewDetailDto;

import java.util.List;

/**
 * ReviewDetail 엔티티 → {@link ReviewDetailDto} 매핑 (api-spec §2.3).
 * <p>
 * JSONB carrier(ScoreBars/QuickSpecs/SpecTable/StringList)를 평탄한 {@code List<...>} 로 풀어 노출한다.
 * carrier 가 null 이면 빈 리스트로 정규화(명세상 기본 {@code []}).
 */
public final class ReviewDetailMapper {

    private ReviewDetailMapper() {
    }

    public static ReviewDetailDto toDto(ReviewDetail r) {
        if (r == null) {
            return null;
        }
        return new ReviewDetailDto(
                r.getOverallScore(),
                r.getSubjectName(),
                r.getVerdictTitle(),
                r.getVerdictSummary(),
                scoreBars(r.getScoreBars()),
                strings(r.getPros()),
                strings(r.getCons()),
                quickSpecs(r.getQuickSpecs()),
                specTable(r.getSpecTable()));
    }

    private static List<ScoreBar> scoreBars(ScoreBars c) {
        return c == null ? List.of() : c.value();
    }

    private static List<QuickSpec> quickSpecs(QuickSpecs c) {
        return c == null ? List.of() : c.value();
    }

    private static List<SpecGroup> specTable(SpecTable c) {
        return c == null ? List.of() : c.value();
    }

    private static List<String> strings(StringList c) {
        return c == null ? List.of() : c.value();
    }
}
