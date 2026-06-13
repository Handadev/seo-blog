package com.wowinfo.service.counting;

/**
 * 조회수 카운팅 추상화 (NFR-11, base_concept 7.4) — hot row(post.view_count) 직접 UPDATE 를 피하기 위한
 * 버퍼 계층. MVP 는 앱 메모리(단일 인스턴스, D-5), 향후 Redis 등으로 교체 가능하도록 인터페이스로 분리한다.
 * <p>
 * {@link #increment} 는 DB 접근 없이 메모리 버퍼만 올려 즉시 응답하고, 주기적 {@link #flush} 가 누적분을
 * 한 번에 {@code UPDATE post SET view_count = view_count + delta} 로 반영한다. 표시값은
 * {@code DB view_count + getBuffered}(아직 플러시 안 된 잔량)로 계산한다.
 */
public interface CountingService {

    /** postId 의 버퍼 카운트를 1 올린다(DB 무접근, 즉시 반환). */
    void increment(long postId);

    /** 아직 플러시되지 않은 postId 의 버퍼 잔량(표시값 = DB + 이 값). */
    long getBuffered(long postId);

    /** 주기 플러시 — 현재 버퍼 스냅샷을 DB 에 반영하고 반영분만큼 버퍼를 차감한다. */
    void flush();

    /** 종료 시 호출 — 남은 버퍼를 한 번에 모두 반영한다(SIGTERM 잔량 보존, X-28). */
    void flushAll();
}
