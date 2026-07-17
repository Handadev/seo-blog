package com.wowinfo.repository;

import com.wowinfo.domain.enums.ReferrerSource;

import java.time.LocalDate;

/**
 * {@code referrer_daily} 한 행의 키(M26). 카운팅 버퍼의 키이자 UPSERT 대상 식별자.
 * <p>
 * {@code day} 는 increment 시점에 KST 로 확정된다(M26-D3 — {@link PostSourceKey} 와 동일 규약).
 * <p>
 * ⚠️ DB PK 는 {@code (day, host)} 로 {@code source} 를 포함하지 않는다(V4). {@code source} 는 {@code host} 에
 * 함수 종속이라 같은 날 같은 호스트가 두 source 를 가질 수 없기 때문이다(M26-D8 비정규화 수용). 버퍼 키에
 * source 를 포함해도 실제로 키가 갈리지 않는 이유가 이것이며, 분류 규칙을 바꾸면 이 전제가 하루 동안만
 * 흔들릴 수 있다(그날 UPSERT 는 먼저 들어온 source 를 유지 — {@link PostRepositoryCustom#applyViewStats} 참조).
 *
 * @param day    KST 기준 날짜(increment 시점 확정)
 * @param host   정규화·상한 처리된 호스트 또는 괄호 버킷
 * @param source 유입 성격
 */
public record ReferrerKey(LocalDate day, String host, ReferrerSource source) {
}
