package com.wowinfo.web.dto.media;

/**
 * 미디어 통계 응답 (M24.2, GET /api/admin/media/stats).
 * <p>
 * totalBytes 는 {@code media.size_bytes}(base 변환본 크기) 의 합산이며 썸네일 등 변형 파일은 미포함(결정 로그
 * 2026-06-25 "base 만 합산"). 빈 테이블이면 0/0.
 *
 * @param totalCount 전체 미디어 레코드 수
 * @param totalBytes base 변환본 총 바이트(변형 미포함)
 */
public record MediaStats(long totalCount, long totalBytes) {
}
