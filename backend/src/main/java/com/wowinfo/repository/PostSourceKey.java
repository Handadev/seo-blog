package com.wowinfo.repository;

import com.wowinfo.domain.enums.ReferrerSource;

import java.time.LocalDate;

/**
 * {@code post_source_daily} 한 행의 키(M26, V4 의 PK 튜플과 1:1). 카운팅 버퍼의 키이자 UPSERT 대상 식별자.
 * <p>
 * {@code day} 는 <b>flush 시점이 아니라 increment 시점</b>에 KST 로 확정된 값이다(M26-D3) — 23:59:58 조회가
 * 00:00:30 에 flush 돼도 이 키가 전날을 들고 있어 전날로 귀속된다. 날짜가 키에 박혀 있다는 것이 그 보장이다.
 *
 * @param postId 대상 글
 * @param day    KST 기준 날짜(increment 시점 확정)
 * @param source 유입 성격
 */
public record PostSourceKey(long postId, LocalDate day, ReferrerSource source) {
}
