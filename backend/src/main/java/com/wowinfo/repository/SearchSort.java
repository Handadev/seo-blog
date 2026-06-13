package com.wowinfo.repository;

/**
 * 검색 결과 정렬 (api-spec §4.6).
 * <p>
 * {@code relevance} 의 ORDER BY 는 검색어(q) 바인딩에 의존해 동적이라(제목 매칭 우선) 절을 enum 에 고정하지
 * 않고 {@link PostRepositoryCustom#search} 내부에서 조립한다. latest/popular 는 고정 절.
 */
public enum SearchSort {

    /** 관련도 — 제목 매칭 우선, 그다음 최신(MVP). */
    RELEVANCE,

    /** 최신순. */
    LATEST,

    /** 인기순(조회수). */
    POPULAR
}
