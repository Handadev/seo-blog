package com.wowinfo.repository;

/**
 * 글 목록 정렬 기준 (api-spec §4.1) — 각 상수가 안전한 ORDER BY 절(고정 문자열)을 보유.
 * <p>
 * 사용자 입력 문자열은 컨트롤러/서비스에서 이 enum 으로 파싱하며(미일치 → 422), SQL 에는 enum 의
 * 고정 절만 들어가므로 인젝션이 불가능하다. {@code rating} 은 {@code type=REVIEW} 조합에서만 허용한다(X-18).
 */
public enum PostSort {

    /** 최신순 — 기본. NULLS LAST 로 published_at 미지정(미래/예약 외) 방어. */
    LATEST("p.published_at DESC NULLS LAST, p.id DESC"),

    /** 인기순 — 조회수. */
    POPULAR("p.view_count DESC, p.id DESC"),

    /** 가나다(제목) — Postgres 기본 콜레이션. */
    TITLE("p.title ASC, p.id ASC"),

    /** 평점순(리뷰) — review_detail.overall_score DESC, 동점 시 발행 최신. type=REVIEW 와 함께만. */
    RATING("rd.overall_score DESC, p.published_at DESC NULLS LAST, p.id DESC");

    private final String orderBy;

    PostSort(String orderBy) {
        this.orderBy = orderBy;
    }

    /** 안전한 ORDER BY 절(컬럼/방향 고정). */
    public String orderByClause() {
        return orderBy;
    }

    /** rating 정렬은 review_detail JOIN 이 필요하다. */
    public boolean needsReviewJoin() {
        return this == RATING;
    }
}
