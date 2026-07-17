package com.wowinfo.service.counting;

import com.wowinfo.domain.enums.ReferrerSource;
import com.wowinfo.repository.PostRepository;
import com.wowinfo.repository.PostSourceKey;
import com.wowinfo.repository.ReferrerKey;
import com.wowinfo.service.referrer.Referrer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import reactor.core.publisher.Mono;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;

/**
 * {@link InMemoryCountingService} 단위 테스트 (M26 §6) — 날짜 귀속·세 버퍼 정합·실패 재시도·차감 의미론.
 * <p>
 * DB 는 모킹하고 {@link Clock} 은 고정 주입한다. 검증 대상은 "버퍼가 무엇을 언제 어떻게 내보내는가"이지
 * SQL 이 아니다(그건 통합 테스트).
 */
class InMemoryCountingServiceTest {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private static final Referrer GOOGLE = new Referrer("google.com", ReferrerSource.SEARCH);
    private static final Referrer CLIEN = new Referrer("clien.net", ReferrerSource.REFERRAL);

    /** KST 로컬 시각 고정 Clock. */
    private static Clock kstClock(String localDateTime) {
        return Clock.fixed(LocalDateTime.parse(localDateTime).atZone(KST).toInstant(), KST);
    }

    /** applyViewStats 호출 인자를 그대로 붙잡아두는 스텁 — 무엇이 나갔는지 단언하기 위함. */
    private static final class CapturingRepo {
        final PostRepository mock = Mockito.mock(PostRepository.class);
        final List<Map<Long, Long>> viewSnaps = new ArrayList<>();
        final List<Map<PostSourceKey, Long>> srcSnaps = new ArrayList<>();
        final List<Map<ReferrerKey, Long>> refSnaps = new ArrayList<>();

        @SuppressWarnings("unchecked")
        CapturingRepo(Mono<Long> result) {
            Mockito.when(mock.applyViewStats(any(), any(), any())).thenAnswer(inv -> {
                viewSnaps.add((Map<Long, Long>) inv.getArgument(0));
                srcSnaps.add((Map<PostSourceKey, Long>) inv.getArgument(1));
                refSnaps.add((Map<ReferrerKey, Long>) inv.getArgument(2));
                return result;
            });
        }
    }

    // ── M26-D3: 날짜 귀속 ───────────────────────────────────

    @Test
    @DisplayName("day 는 increment 시점에 확정된다 — 23:59:58 조회는 00:00:30 에 flush 돼도 전날 귀속")
    void dayIsPinnedAtIncrementTimeNotFlushTime() {
        CapturingRepo repo = new CapturingRepo(Mono.just(1L));
        // 증가는 7/17 23:59:58 에 일어난다.
        InMemoryCountingService svc =
                new InMemoryCountingService(repo.mock, kstClock("2026-07-17T23:59:58"));
        svc.increment(1L, GOOGLE);

        // 반영은 날이 바뀐 뒤(7/18 00:00:30)에 일어나지만, 키에 박힌 날짜는 바뀌지 않는다.
        // (flush 는 clock 을 다시 읽지 않는다 — 이 테스트가 그 회귀 가드다.)
        svc.flush();

        LocalDate expected = LocalDate.of(2026, 7, 17);
        assertEquals(Map.of(new PostSourceKey(1L, expected, ReferrerSource.SEARCH), 1L), repo.srcSnaps.get(0));
        assertEquals(Map.of(new ReferrerKey(expected, "google.com", ReferrerSource.SEARCH), 1L),
                repo.refSnaps.get(0));
    }

    @Test
    @DisplayName("KST 기준 — UTC 로 끊으면 전날이 될 시각(00:30 KST)이 당일로 귀속된다")
    void dayUsesKstNotUtc() {
        CapturingRepo repo = new CapturingRepo(Mono.just(1L));
        // 2026-07-18 00:30 KST = 2026-07-17 15:30 UTC. UTC 로 끊으면 17일이 된다.
        InMemoryCountingService svc =
                new InMemoryCountingService(repo.mock, kstClock("2026-07-18T00:30:00"));
        svc.increment(1L, GOOGLE);
        svc.flush();

        assertEquals(LocalDate.of(2026, 7, 18), repo.srcSnaps.get(0).keySet().iterator().next().day());
    }

    // ── 세 버퍼 동시 증가 ───────────────────────────────────

    @Test
    @DisplayName("한 번의 increment 가 세 버퍼에 함께 반영된다")
    void incrementBumpsAllThreeBuffers() {
        CapturingRepo repo = new CapturingRepo(Mono.just(1L));
        InMemoryCountingService svc = new InMemoryCountingService(repo.mock, kstClock("2026-07-17T12:00:00"));

        svc.increment(1L, GOOGLE);
        svc.increment(1L, GOOGLE);
        svc.increment(1L, CLIEN);
        svc.increment(2L, CLIEN);

        assertEquals(3L, svc.getBuffered(1L));
        assertEquals(1L, svc.getBuffered(2L));

        svc.flush();

        LocalDate day = LocalDate.of(2026, 7, 17);
        assertEquals(Map.of(1L, 3L, 2L, 1L), repo.viewSnaps.get(0));
        assertEquals(Map.of(
                new PostSourceKey(1L, day, ReferrerSource.SEARCH), 2L,
                new PostSourceKey(1L, day, ReferrerSource.REFERRAL), 1L,
                new PostSourceKey(2L, day, ReferrerSource.REFERRAL), 1L), repo.srcSnaps.get(0));
        assertEquals(Map.of(
                new ReferrerKey(day, "google.com", ReferrerSource.SEARCH), 2L,
                new ReferrerKey(day, "clien.net", ReferrerSource.REFERRAL), 2L), repo.refSnaps.get(0));
    }

    @Test
    @DisplayName("정합성(M26-D6) — 두 롤업 버퍼의 합이 항상 일치한다")
    void twoRollupBuffersAlwaysSumEqual() {
        CapturingRepo repo = new CapturingRepo(Mono.just(1L));
        InMemoryCountingService svc = new InMemoryCountingService(repo.mock, kstClock("2026-07-17T12:00:00"));

        svc.increment(1L, GOOGLE);
        svc.increment(2L, CLIEN);
        svc.increment(3L, new Referrer("(direct)", ReferrerSource.DIRECT));
        svc.increment(1L, new Referrer("(internal)", ReferrerSource.INTERNAL));
        svc.flush();

        long srcTotal = repo.srcSnaps.get(0).values().stream().mapToLong(Long::longValue).sum();
        long refTotal = repo.refSnaps.get(0).values().stream().mapToLong(Long::longValue).sum();
        long viewTotal = repo.viewSnaps.get(0).values().stream().mapToLong(Long::longValue).sum();
        assertEquals(4L, viewTotal);
        assertEquals(viewTotal, srcTotal);
        assertEquals(srcTotal, refTotal);
    }

    // ── 실패 시 재시도 ──────────────────────────────────────

    @Test
    @DisplayName("flush 실패 시 세 버퍼 모두 차감하지 않고 함께 재시도한다 (드리프트 방지)")
    void flushFailureSkipsSubtractOnAllThreeBuffers() {
        CapturingRepo failing = new CapturingRepo(Mono.error(new IllegalStateException("DB down")));
        InMemoryCountingService svc =
                new InMemoryCountingService(failing.mock, kstClock("2026-07-17T12:00:00"));
        svc.increment(1L, GOOGLE);
        svc.increment(1L, GOOGLE);

        svc.flush(); // 실패 — 예외는 흡수되고 버퍼는 그대로여야 한다

        assertEquals(2L, svc.getBuffered(1L), "실패했는데 view 버퍼가 차감됐다 → 조회수 유실");

        // 다음 주기에 성공하면 세 버퍼가 함께, 정확히 한 번만 반영된다.
        CapturingRepo ok = new CapturingRepo(Mono.just(1L));
        InMemoryCountingService retried =
                new InMemoryCountingService(ok.mock, kstClock("2026-07-17T12:00:00"));
        retried.increment(1L, GOOGLE);
        retried.increment(1L, GOOGLE);
        retried.flush();

        LocalDate day = LocalDate.of(2026, 7, 17);
        assertEquals(Map.of(1L, 2L), ok.viewSnaps.get(0));
        assertEquals(Map.of(new PostSourceKey(1L, day, ReferrerSource.SEARCH), 2L), ok.srcSnaps.get(0));
        assertEquals(Map.of(new ReferrerKey(day, "google.com", ReferrerSource.SEARCH), 2L), ok.refSnaps.get(0));
        assertEquals(0L, retried.getBuffered(1L));
    }

    @Test
    @DisplayName("실패 후 재시도 시 세 스냅샷이 동일한 양을 함께 들고 간다 (부분 반영 없음)")
    void retryCarriesAllThreeSnapshotsTogether() {
        CapturingRepo failing = new CapturingRepo(Mono.error(new IllegalStateException("DB down")));
        InMemoryCountingService svc =
                new InMemoryCountingService(failing.mock, kstClock("2026-07-17T12:00:00"));
        svc.increment(1L, GOOGLE);

        svc.flush();
        svc.flush(); // 두 번째 시도

        assertEquals(2, failing.viewSnaps.size(), "재시도가 일어나지 않았다");
        // 두 시도가 같은 양을 들고 간다 — 한쪽만 차감돼 어긋나지 않았다는 뜻.
        assertEquals(failing.viewSnaps.get(0), failing.viewSnaps.get(1));
        assertEquals(failing.srcSnaps.get(0), failing.srcSnaps.get(1));
        assertEquals(failing.refSnaps.get(0), failing.refSnaps.get(1));
    }

    // ── 스냅샷~차감 의미론 ──────────────────────────────────

    @Test
    @DisplayName("스냅샷~반영 사이 들어온 증가분은 보존된다 (getAndSet(0) 이 아닌 정확한 차감)")
    void incrementsDuringFlushArePreserved() {
        AtomicInteger calls = new AtomicInteger();
        PostRepository repo = Mockito.mock(PostRepository.class);
        InMemoryCountingService[] holder = new InMemoryCountingService[1];

        Mockito.when(repo.applyViewStats(any(), any(), any())).thenAnswer(inv -> {
            // DB 반영이 진행되는 "동안" 새 조회가 들어온 상황을 재현한다.
            if (calls.incrementAndGet() == 1) {
                holder[0].increment(1L, GOOGLE);
            }
            return Mono.just(1L);
        });

        InMemoryCountingService svc = new InMemoryCountingService(repo, kstClock("2026-07-17T12:00:00"));
        holder[0] = svc;

        svc.increment(1L, GOOGLE);
        svc.increment(1L, GOOGLE);
        svc.flush(); // 스냅샷=2, 반영 중 +1 → 차감은 정확히 2 만

        assertEquals(1L, svc.getBuffered(1L), "반영 중 들어온 증가분이 0 으로 덮어써졌다");
    }

    @Test
    @DisplayName("동시 increment 와 반복 flush 사이에 조회가 유실되지 않는다 (M-1: remove 가드 무효 회귀)")
    void concurrentIncrementsAreNeverLostAcrossFlushes() throws Exception {
        // M-1 은 addAndGet 과 remove(key,counter) '사이'에 다른 스레드의 increment 가 끼는 멀티스레드
        // 인터리빙이다(단일 스레드로는 재현 불가). 반영된 delta 를 전부 누적해 총합이 정확히 보존되는지 본다.
        // 과거 AtomicLong+동일성 remove 구현은 0 도달 순간 끼어든 increment 를 키와 함께 지워 총합이 모자랐다.
        // 키가 희소한 롤업 버퍼일수록(매 flush 마다 0 도달) 이 경로를 자주 탄다 → postSource/referrer 로 검증.
        PostRepository repo = Mockito.mock(PostRepository.class);
        Map<PostSourceKey, Long> appliedTotal = new java.util.concurrent.ConcurrentHashMap<>();
        Mockito.when(repo.applyViewStats(any(), any(), any())).thenAnswer(inv -> {
            Map<PostSourceKey, Long> src = inv.getArgument(1);
            src.forEach((k, v) -> appliedTotal.merge(k, v, Long::sum));
            return Mono.just(1L);
        });

        InMemoryCountingService svc = new InMemoryCountingService(repo, kstClock("2026-07-17T12:00:00"));

        int threads = 8;
        int perThread = 5_000;
        // 각 스레드가 서로 다른 postId → 희소 키. 매 flush 마다 대부분 0 에 도달 = remove 경로 최대 노출.
        var pool = java.util.concurrent.Executors.newFixedThreadPool(threads + 1);
        var start = new java.util.concurrent.CountDownLatch(1);
        var done = new java.util.concurrent.atomic.AtomicBoolean(false);

        List<java.util.concurrent.Future<?>> futures = new ArrayList<>();
        for (int t = 0; t < threads; t++) {
            long postId = 100 + t;
            futures.add(pool.submit(() -> {
                try {
                    start.await();
                    for (int i = 0; i < perThread; i++) {
                        svc.increment(postId, GOOGLE);
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }));
        }
        // flush 를 계속 돌려 increment 와 겹치게 한다.
        futures.add(pool.submit(() -> {
            try {
                start.await();
                while (!done.get()) {
                    svc.flush();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }));

        start.countDown();
        for (int t = 0; t < threads; t++) {
            futures.get(t).get();
        }
        done.set(true);
        pool.shutdown();
        assertTrue(pool.awaitTermination(30, java.util.concurrent.TimeUnit.SECONDS), "풀 종료 타임아웃");
        svc.flush(); // 잔량 마무리

        long grandTotal = appliedTotal.values().stream().mapToLong(Long::longValue).sum();
        assertEquals((long) threads * perThread, grandTotal,
                "동시 increment 총합이 반영 delta 합과 정확히 일치해야 한다(유실·중복 0)");
        // 모든 버퍼가 비었는지 — 반영 후 잔량 0.
        for (int t = 0; t < threads; t++) {
            assertEquals(0L, svc.getBuffered(100 + t), "반영 후 버퍼 잔량 0");
        }
    }

    @Test
    @DisplayName("0 이 된 키는 세 버퍼 모두에서 제거된다 (메모리 누수 방지)")
    void zeroedKeysAreRemovedFromAllBuffers() throws Exception {
        CapturingRepo repo = new CapturingRepo(Mono.just(1L));
        InMemoryCountingService svc = new InMemoryCountingService(repo.mock, kstClock("2026-07-17T12:00:00"));
        svc.increment(1L, GOOGLE);
        svc.increment(2L, CLIEN);
        svc.flush();

        assertEquals(0, bufferSize(svc, "buffer"));
        assertEquals(0, bufferSize(svc, "postSourceBuffer"));
        assertEquals(0, bufferSize(svc, "referrerBuffer"));
    }

    @Test
    @DisplayName("빈 버퍼면 DB 를 건드리지 않는다")
    void emptyBufferSkipsDb() {
        CapturingRepo repo = new CapturingRepo(Mono.just(0L));
        InMemoryCountingService svc = new InMemoryCountingService(repo.mock, kstClock("2026-07-17T12:00:00"));

        svc.flush();

        Mockito.verify(repo.mock, Mockito.never()).applyViewStats(any(), any(), any());
    }

    @Test
    @DisplayName("flushAll(종료 훅, X-28)이 세 버퍼 잔량을 모두 내보낸다")
    void flushAllDrainsAllThreeBuffers() {
        CapturingRepo repo = new CapturingRepo(Mono.just(1L));
        InMemoryCountingService svc = new InMemoryCountingService(repo.mock, kstClock("2026-07-17T12:00:00"));
        svc.increment(1L, GOOGLE);

        svc.stop(); // SmartLifecycle 종료 경로 → flushAll → flush

        assertTrue(repo.viewSnaps.size() >= 1, "종료 시 잔량이 반영되지 않았다");
        assertEquals(Map.of(1L, 1L), repo.viewSnaps.get(0));
        assertEquals(1, repo.srcSnaps.get(0).size());
        assertEquals(1, repo.refSnaps.get(0).size());
        assertEquals(0L, svc.getBuffered(1L));
    }

    @Test
    @DisplayName("getBuffered 는 postId 직접 조회 — 통계 버퍼가 커져도 O(1) (핫패스 회귀 가드)")
    void getBufferedReadsDedicatedBufferOnly() throws Exception {
        CapturingRepo repo = new CapturingRepo(Mono.just(1L));
        InMemoryCountingService svc = new InMemoryCountingService(repo.mock, kstClock("2026-07-17T12:00:00"));

        // 통계 버퍼에 서로 다른 호스트 키를 많이 쌓아도 view 버퍼는 postId 하나만 갖는다.
        for (int i = 0; i < 200; i++) {
            svc.increment(1L, new Referrer("host" + i + ".example", ReferrerSource.REFERRAL));
        }
        assertEquals(200L, svc.getBuffered(1L));
        assertEquals(1, bufferSize(svc, "buffer"), "view 버퍼가 통계 키로 오염됐다 — getBuffered 가 O(n) 이 된다");
        assertEquals(200, bufferSize(svc, "referrerBuffer"));
    }

    /** 내부 버퍼 크기 확인 — 키 제거·핫패스 분리는 외부 API 로 관측할 수 없어 리플렉션으로 본다. */
    private static int bufferSize(InMemoryCountingService svc, String field) throws Exception {
        var f = InMemoryCountingService.class.getDeclaredField(field);
        f.setAccessible(true);
        return ((Map<?, ?>) f.get(svc)).size();
    }
}
