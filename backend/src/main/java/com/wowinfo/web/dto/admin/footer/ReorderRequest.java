package com.wowinfo.web.dto.admin.footer;

import java.util.List;

/**
 * 원자적 재정렬 요청 (M20.3, 카테고리 {@code CategoryOrderRequest} 패턴 재사용).
 * {@code ids} 배열 순서가 곧 sort_order(0-based). 그룹·링크 reorder 공용.
 */
public record ReorderRequest(List<Long> ids) {
}
