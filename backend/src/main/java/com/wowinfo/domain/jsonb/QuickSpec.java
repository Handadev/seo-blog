package com.wowinfo.domain.jsonb;

/**
 * review_detail.quick_specs 요소 (data-model §6.3) — 핵심 스펙(보통 4종).
 *
 * @param label 항목명(예: "가격")
 * @param value 값(예: "5,499만원~")
 */
public record QuickSpec(String label, String value) {}
