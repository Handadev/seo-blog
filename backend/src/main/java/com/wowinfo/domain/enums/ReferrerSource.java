package com.wowinfo.domain.enums;

/**
 * 유입 성격 (M26, doc/design-m26-view-stats.md §4.3). post_source_daily.source · referrer_daily.source 의 값.
 * <p>
 * 모든 조회는 정확히 하나의 source 로 분류된다 — 그래서 {@code post_source_daily} 를 source 로 합산하면
 * 글별 일일 조회수가 되고, 별도 조회수 롤업 테이블이 필요 없다(M26-D2b).
 * <p>
 * {@link #INTERNAL} 을 버리지 않고 기록하는 이유(M26-D6): 같은 날
 * {@code sum(post_source_daily.views) == sum(referrer_daily.views)} 가 성립해 정합성 자체 검증이 가능해진다.
 * <p>
 * DB CHECK 제약(V4)과 이 enum 의 상수 집합은 **함께** 바뀌어야 한다.
 */
public enum ReferrerSource {

    /** 검색엔진 결과에서 클릭 — 구글·네이버·다음·빙 등. 검색어는 알 수 없다(브라우저가 전달하지 않음). */
    SEARCH,

    /** SNS 에서 클릭 — 인스타·X·페북·네이버 블로그/카페 등. */
    SOCIAL,

    /** 외부 링크에서 클릭 — 커뮤니티·뉴스·다른 블로그. allowlist 미매칭 = 잔여 범주이자 long tail. */
    REFERRAL,

    /** 출처 정보 없음 — 주소 직접 입력·북마크·앱에서 클릭 등(referrer 부재/파싱 실패). */
    DIRECT,

    /** 사이트 내 이동 — 자기 도메인에서 온 유입. */
    INTERNAL
}
