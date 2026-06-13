package com.wowinfo.web.dto.admin.taxonomy;

import java.util.List;

/**
 * 카테고리 원자적 재정렬 요청 (api-spec §5.4 비고, Q-API-6).
 * <p>
 * {@code categoryIds} 배열의 순서가 곧 sort_order(0-based index) 다. 서비스가 단일 트랜잭션으로
 * 일괄 갱신한다 — 일부만 반영되는 부분 적용을 막는다.
 *
 * @param categoryIds 새 정렬 순서대로 나열된 카테고리 id 배열
 */
public record CategoryOrderRequest(List<Long> categoryIds) {
}
