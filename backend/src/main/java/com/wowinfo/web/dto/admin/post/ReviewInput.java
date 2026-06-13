package com.wowinfo.web.dto.admin.post;

import com.wowinfo.domain.jsonb.QuickSpec;
import com.wowinfo.domain.jsonb.ScoreBar;
import com.wowinfo.domain.jsonb.SpecGroup;

import java.math.BigDecimal;
import java.util.List;

/**
 * 리뷰 상세 입력 (api-spec §5.1.1 {@code review}) — {@code type=REVIEW} 글 작성/수정 시 동반.
 * <p>
 * 응답 {@link com.wowinfo.web.dto.ReviewDetailDto} 와 동형 필드. JSONB 요소 타입(ScoreBar/QuickSpec/
 * SpecGroup)을 그대로 받아 carrier 로 감싸 저장한다. 누락 리스트는 서비스가 빈 리스트로 정규화한다.
 *
 * @param overallScore 0~5(0.5 단위) — 서비스 검증(범위 초과 422)
 */
public record ReviewInput(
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
