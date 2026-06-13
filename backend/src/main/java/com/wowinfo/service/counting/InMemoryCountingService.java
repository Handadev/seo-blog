package com.wowinfo.service.counting;

import com.wowinfo.repository.PostRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * 앱 메모리 기반 조회수 버퍼 (base_concept 7.4, data-model 부록 C.3) — 단일 인스턴스 전제(D-5).
 * <p>
 * {@link #increment} 는 {@code ConcurrentHashMap<postId, AtomicLong>} 버퍼만 +1 하고 즉시 반환한다(DB 무접근).
 * {@link #flush} 가 {@link #FLUSH_INTERVAL_MS}(60초)마다 버퍼 스냅샷을 떠서 {@code UPDATE post SET view_count
 * = view_count + :delta} 로 한 번에 반영하고, 반영한 양만큼만 버퍼에서 빼낸다(스냅샷~반영 사이 들어온 증가분은
 * 다음 주기로 보존). hot row UPDATE 를 N초당 1회로 모아 동시성 부하를 낮춘다.
 * <p>
 * {@link SmartLifecycle#stop()} 에서 {@link #flushAll} 을 1회 블로킹 호출해 SIGTERM 종료 시 잔량 손실을 막는다
 * (X-28). 시작은 다른 빈보다 늦게(낮은 phase 우선이 아니라 늦은 phase), 종료는 먼저 수행되도록 높은 phase 로 둔다.
 */
@Service
public class InMemoryCountingService implements CountingService, SmartLifecycle {

    private static final Logger log = LoggerFactory.getLogger(InMemoryCountingService.class);

    /** 플러시 주기(ms). @Scheduled fixedDelay 와 동일하게 60초. */
    static final long FLUSH_INTERVAL_MS = 60_000L;

    /** 종료 훅 flushAll 의 블로킹 타임아웃 — DB 가 멈춰도 종료가 무한 대기하지 않도록 상한. */
    private static final Duration SHUTDOWN_FLUSH_TIMEOUT = Duration.ofSeconds(10);

    private final PostRepository postRepository;
    private final ConcurrentHashMap<Long, AtomicLong> buffer = new ConcurrentHashMap<>();
    private volatile boolean running;

    public InMemoryCountingService(PostRepository postRepository) {
        this.postRepository = postRepository;
    }

    @Override
    public void increment(long postId) {
        buffer.computeIfAbsent(postId, k -> new AtomicLong()).incrementAndGet();
    }

    @Override
    public long getBuffered(long postId) {
        AtomicLong counter = buffer.get(postId);
        return counter == null ? 0L : counter.get();
    }

    /**
     * 주기 플러시(60초). 각 postId 의 현재값을 {@code getAndSet(0)} 가 아니라 스냅샷 후 정확히 그만큼만
     * 차감(addAndGet(-snapshot))한다 — DB 반영하는 동안 들어온 새 증가분을 0 으로 덮어쓰지 않기 위함.
     */
    @Override
    @Scheduled(fixedDelay = FLUSH_INTERVAL_MS)
    public void flush() {
        Map<Long, Long> snapshot = snapshot();
        if (snapshot.isEmpty()) {
            return;
        }
        try {
            postRepository.incrementViewCounts(snapshot)
                    .block(SHUTDOWN_FLUSH_TIMEOUT);
            subtract(snapshot);
        } catch (RuntimeException ex) {
            // 반영 실패 시 버퍼를 차감하지 않아 다음 주기에 재시도된다(증가분 손실 방지).
            log.warn("조회수 플러시 실패 — 다음 주기에 재시도합니다. pending={}", snapshot.size(), ex);
        }
    }

    @Override
    public void flushAll() {
        // 종료 경로 — 주기 플러시와 동일 로직(스냅샷→반영→차감). 한 번 호출.
        flush();
    }

    /** 현재 버퍼에서 양수인 postId 만 스냅샷으로 복사(반영 대상). */
    private Map<Long, Long> snapshot() {
        Map<Long, Long> snapshot = new HashMap<>();
        buffer.forEach((postId, counter) -> {
            long value = counter.get();
            if (value > 0L) {
                snapshot.put(postId, value);
            }
        });
        return snapshot;
    }

    /** 반영 완료한 스냅샷 양만큼만 버퍼에서 차감한다(0 이 되면 키 제거로 메모리 누수 방지). */
    private void subtract(Map<Long, Long> snapshot) {
        snapshot.forEach((postId, applied) -> {
            AtomicLong counter = buffer.get(postId);
            if (counter != null && counter.addAndGet(-applied) <= 0L) {
                // remove 는 현재값이 인자와 같을 때만 제거하므로, 그 사이 증가가 있었으면 유지된다.
                buffer.remove(postId, counter);
            }
        });
    }

    // ── SmartLifecycle: SIGTERM 종료 훅 ──

    @Override
    public void start() {
        running = true;
    }

    @Override
    public void stop() {
        running = false;
        // 종료 시 남은 잔량을 마지막으로 한 번 반영(X-28). 블로킹은 flush() 내부에서 타임아웃 처리.
        try {
            flushAll();
        } catch (RuntimeException ex) {
            log.warn("종료 시 조회수 잔량 플러시 실패", ex);
        }
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    /**
     * 가장 늦게 시작 / 가장 먼저 종료되도록 가장 큰 phase 로. 종료 순서상 DB 연결(R2DBC)이 닫히기 전에
     * flushAll 이 끝나도록 보수적으로 높은 우선순위를 준다.
     */
    @Override
    public int getPhase() {
        return Integer.MAX_VALUE;
    }
}
