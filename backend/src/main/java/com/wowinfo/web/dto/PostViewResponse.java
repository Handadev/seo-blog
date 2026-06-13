package com.wowinfo.web.dto;

/**
 * 조회수 증가 응답 (api-spec §4.3) — {@code {slug, viewCount}}.
 * <p>
 * {@code viewCount} 는 표시값(DB {@code view_count} + 아직 플러시되지 않은 버퍼 잔량)이라 방금 올린 +1 이
 * 즉시 반영된 값이다(seo §7 — 조회수 변동으로 페이지를 revalidate 하지 않는 동적 섬이 이 값을 표시).
 */
public record PostViewResponse(String slug, long viewCount) {
}
