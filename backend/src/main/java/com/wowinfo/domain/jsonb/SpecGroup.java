package com.wowinfo.domain.jsonb;

import java.util.List;

/**
 * review_detail.spec_table 요소 — 그룹 → 행 2단 구조 (data-model §6.4).
 * 그룹 없는 단순 표는 {@code group=""} 로 저장(에디터 MVP 단일 그룹, X-26).
 *
 * @param group 그룹명(빈 문자열 허용)
 * @param rows  행 목록
 */
public record SpecGroup(String group, List<SpecRow> rows) {}
