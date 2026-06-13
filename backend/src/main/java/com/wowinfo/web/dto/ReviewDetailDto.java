package com.wowinfo.web.dto;

import com.wowinfo.domain.jsonb.QuickSpec;
import com.wowinfo.domain.jsonb.ScoreBar;
import com.wowinfo.domain.jsonb.SpecGroup;

import java.math.BigDecimal;
import java.util.List;

/**
 * ReviewDetail 응답 DTO (api-spec §2.3) — {@code type=REVIEW} 상세에만 포함.
 * <p>
 * JSONB 요소 타입(M1 domain/jsonb)을 그대로 재사용한다: {@link ScoreBar}{label,score},
 * {@link QuickSpec}{label,value}(= api-spec 의 KeyValue 동형), {@link SpecGroup}{group,rows(SpecRow)}.
 * carrier(ScoreBars/QuickSpecs/SpecTable/StringList)는 평탄한 {@code List<...>} 로 풀어 노출한다.
 *
 * @param overallScore   0~5(0.5 단위), JSON-LD ratingValue
 * @param subjectName    nullable — 리뷰 대상 제품명, 미입력 시 프론트가 title 폴백
 * @param scoreBars      기본 {@code []}
 * @param pros           기본 {@code []}
 * @param cons           기본 {@code []}
 * @param quickSpecs     기본 {@code []}(KeyValue = QuickSpec)
 * @param specTable      그룹→행 2단, 기본 {@code []}
 */
public record ReviewDetailDto(
        BigDecimal overallScore,
        String subjectName,
        String verdictTitle,
        String verdictSummary,
        List<ScoreBar> scoreBars,
        List<String> pros,
        List<String> cons,
        List<QuickSpec> quickSpecs,
        List<SpecGroup> specTable) {
}
