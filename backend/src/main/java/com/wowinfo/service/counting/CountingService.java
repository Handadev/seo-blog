package com.wowinfo.service.counting;

import com.wowinfo.service.referrer.Referrer;

/**
 * 조회수 카운팅 추상화 (NFR-11, base_concept 7.4) — hot row(post.view_count) 직접 UPDATE 를 피하기 위한
 * 버퍼 계층. MVP 는 앱 메모리(단일 인스턴스, D-5), 향후 Redis 등으로 교체 가능하도록 인터페이스로 분리한다.
 * <p>
 * {@link #increment} 는 DB 접근 없이 메모리 버퍼만 올려 즉시 응답하고, 주기적 {@link #flush} 가 누적분을
 * 한 번에 반영한다. 표시값은 {@code DB view_count + getBuffered}(아직 플러시 안 된 잔량)로 계산한다.
 * <p>
 * M26 에서 통계 롤업(글별 × source, 사이트 전체 × host)이 같은 버퍼 계층에 얹혔다. 조회수와 통계는
 * <b>같은 호출에서 함께</b> 증가하고 <b>같은 트랜잭션으로 함께</b> 반영된다 — 그래서 두 숫자가 어긋날 수 없다.
 */
public interface CountingService {

    /**
     * postId 의 버퍼 카운트를 1 올리고, 같은 조회를 통계 버퍼에도 함께 반영한다(DB 무접근, 즉시 반환).
     * <p>
     * referrer 없는 오버로드를 두지 않는 이유(M26 §4.2): 진입점이 둘이면 한쪽 호출이 조회수만 올리고
     * 통계를 빠뜨려 두 숫자가 조용히 어긋난다. 출처를 모르는 조회도 {@code null} 이 아니라 명시적
     * {@code (direct)} 버킷으로 분류해 전달한다.
     *
     * @param referrer 정규화·분류된 유입 출처(null 불가) — {@link com.wowinfo.service.referrer.ReferrerClassifier} 산출물
     */
    void increment(long postId, Referrer referrer);

    /** 아직 플러시되지 않은 postId 의 버퍼 잔량(표시값 = DB + 이 값). 모든 조회 요청이 타는 O(1) 핫패스. */
    long getBuffered(long postId);

    /** 주기 플러시 — 현재 버퍼 스냅샷을 DB 에 반영하고 반영분만큼 버퍼를 차감한다. */
    void flush();

    /** 종료 시 호출 — 남은 버퍼를 한 번에 모두 반영한다(SIGTERM 잔량 보존, X-28). */
    void flushAll();
}
