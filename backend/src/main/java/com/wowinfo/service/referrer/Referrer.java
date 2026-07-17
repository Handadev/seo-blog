package com.wowinfo.service.referrer;

import com.wowinfo.domain.enums.ReferrerSource;

/**
 * 분류된 유입 출처 (M26, doc/design-m26-view-stats.md §4.3) — {@link ReferrerClassifier} 의 산출물이자
 * {@code referrer_daily} 한 행의 키(host, source).
 * <p>
 * 두 필드 모두 null 이 아니다. 출처를 알 수 없는 경우도 {@code null} 이 아니라 명시적 버킷
 * ({@link ReferrerClassifier#BUCKET_DIRECT} / {@link ReferrerSource#DIRECT})으로 표현한다 — 모든 조회가
 * 정확히 하나의 행에 귀속돼야 정합성 자체 검증(M26-D6, 두 롤업의 views 합 일치)이 성립하기 때문이다.
 * <p>
 * {@code host} 는 정규화·검증·상한 처리를 마친 값이라 그대로 DB 에 넣어도 안전하다(≤120자, 호스트명 문법).
 *
 * @param host   정규화된 호스트명 또는 괄호 버킷({@code (direct)}·{@code (internal)}·{@code (other)})
 * @param source 유입 성격 — {@code host} 로부터 분류된 값(M26-D8 비정규화 수용)
 */
public record Referrer(String host, ReferrerSource source) {

    /** 출처 미상 — {@code (direct)}/DIRECT. 분류 실패·referrer 부재의 공통 귀착지이자 null 대비 안전 기본값. */
    public static final Referrer DIRECT =
            new Referrer(ReferrerClassifier.BUCKET_DIRECT, ReferrerSource.DIRECT);
}
