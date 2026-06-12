package com.wowinfo.domain.jsonb;

/**
 * review_detail.spec_table 그룹 내 행 (data-model §6.4).
 *
 * @param label 라벨(예: "구동방식")
 * @param value 값(예: "듀얼모터 AWD")
 */
public record SpecRow(String label, String value) {}
