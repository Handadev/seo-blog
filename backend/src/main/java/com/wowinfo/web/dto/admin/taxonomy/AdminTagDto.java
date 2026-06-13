package com.wowinfo.web.dto.admin.taxonomy;

/**
 * 관리자 태그 응답 (api-spec §5.5, screen-spec §5.8) — 공개 {@code TagDto}(2.5) + {@code postCount}.
 * <p>
 * 공개 조회 회귀를 막기 위해 공개 DTO 를 건드리지 않고 admin 목록 전용으로 분리한다(screen-spec 의 "글 수" 컬럼 근거).
 * 공개 인기 태그({@code TagWithCountDto})는 PUBLISHED 만 세지만, 관리 화면의 {@code postCount} 는 상태 무관
 * 전체 연결 글 수다(관리자는 임시저장·예약 포함 전부를 관리·병합 판단한다). 집계는 단일 GROUP BY 로 일괄(N+1 회피).
 *
 * @param id        태그 id
 * @param slug      slug
 * @param name      표시명
 * @param postCount 연결된 전체 글 수(상태 무관)
 */
public record AdminTagDto(Long id, String slug, String name, long postCount) {
}
