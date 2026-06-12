package com.wowinfo.domain.jsonb;

import java.math.BigDecimal;

/**
 * review_detail.score_bars 요소 (data-model §6.1).
 * 막대 길이(width %)는 score/5*100 으로 프론트에서 파생 — 저장하지 않는다.
 *
 * @param label 항목명(필수)
 * @param score 0~5, 0.5 단위
 */
public record ScoreBar(String label, BigDecimal score) {}
