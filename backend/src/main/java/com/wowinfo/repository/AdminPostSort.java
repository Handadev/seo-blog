package com.wowinfo.repository;

/**
 * 관리자 글 목록 정렬 기준 (api-spec §5.1.4) — 각 상수가 안전한 ORDER BY 절(고정 문자열)을 보유.
 * <p>
 * 공개 {@link PostSort} 와 달리 {@code latest} = <b>updated_at DESC</b>(작업 최신순). 사용자 입력은
 * 서비스에서 이 enum 으로 파싱(미일치 → 422)하므로 SQL 에는 고정 절만 들어가 인젝션이 불가능하다.
 */
public enum AdminPostSort {

    /** 작업 최신순 — updated_at DESC(기본). */
    LATEST("p.updated_at DESC, p.id DESC"),

    /** 발행날짜순 — published_at DESC(미발행/미래예약의 NULL 은 뒤로). */
    PUBLISHED("p.published_at DESC NULLS LAST, p.id DESC"),

    /** 조회수순. */
    VIEWS("p.view_count DESC, p.id DESC"),

    /** 가나다(제목). */
    TITLE("p.title ASC, p.id ASC");

    private final String orderBy;

    AdminPostSort(String orderBy) {
        this.orderBy = orderBy;
    }

    public String orderByClause() {
        return orderBy;
    }
}
