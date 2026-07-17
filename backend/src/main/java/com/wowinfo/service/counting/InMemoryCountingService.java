package com.wowinfo.service.counting;

import com.wowinfo.repository.PostRepository;
import com.wowinfo.repository.PostSourceKey;
import com.wowinfo.repository.ReferrerKey;
import com.wowinfo.service.referrer.Referrer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.SmartLifecycle;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 앱 메모리 기반 조회수·통계 버퍼 (base_concept 7.4, data-model 부록 C.3, M26 §4.2) — 단일 인스턴스 전제(D-5).
 * <p>
 * {@link #increment} 는 세 버퍼만 +1 하고 즉시 반환한다(DB 무접근). {@link #flush} 가
 * {@link #FLUSH_INTERVAL_MS}(60초)마다 세 버퍼의 스냅샷을 떠서 <b>하나의 트랜잭션</b>으로 반영하고
 * (조회수 UPDATE + 롤업 2종 UPSERT), 반영한 양만큼만 버퍼에서 빼낸다(스냅샷~반영 사이 들어온 증가분은
 * 다음 주기로 보존). hot row UPDATE 를 N초당 1회로 모아 동시성 부하를 낮춘다.
 * <p>
 * <b>버퍼를 셋으로 나눈 이유</b>(M26-D4): {@code (postId, day, host)} 단일 키로 통합하면
 * {@link #getBuffered(long)} 가 맵 전체를 훑어야 한다(O(n)). 이 메서드는 모든 조회 요청의 핫패스라 O(1) 을
 * 깨뜨릴 수 없다. 이원화의 안전성은 "함께 증가 · 같은 트랜잭션으로 함께 반영 · 실패 시 함께 미차감"이
 * 보장한다 — 드리프트가 생길 틈이 없다.
 * <p>
 * <b>날짜 귀속</b>(M26-D3): {@code day} 는 flush 시점이 아니라 {@link #increment} 시점에 KST 로 확정해 키에
 * 박는다. 23:59:58 조회가 00:00:30 에 flush 돼도 전날로 정확히 귀속된다. {@link Clock} 은 주입받아
 * 테스트가 경계를 검증할 수 있게 한다(하드코딩 금지).
 * <p>
 * {@link SmartLifecycle#stop()} 에서 {@link #flushAll} 을 1회 블로킹 호출해 SIGTERM 종료 시 잔량 손실을 막는다
 * (X-28). 세 버퍼가 같은 {@link #flush} 를 타므로 이 보호는 통계에도 자동 적용된다.
 */
@Service
public class InMemoryCountingService implements CountingService, SmartLifecycle {

    private static final Logger log = LoggerFactory.getLogger(InMemoryCountingService.class);

    /** 플러시 주기(ms). @Scheduled fixedDelay 와 동일하게 60초. */
    static final long FLUSH_INTERVAL_MS = 60_000L;

    /** 종료 훅 flushAll 의 블로킹 타임아웃 — DB 가 멈춰도 종료가 무한 대기하지 않도록 상한. */
    private static final Duration SHUTDOWN_FLUSH_TIMEOUT = Duration.ofSeconds(10);

    /** 날짜 경계 기준(M26-D3) — UTC 로 끊으면 오전 9시에 하루가 바뀌는 그래프가 된다. 되돌릴 수 없다. */
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final PostRepository postRepository;
    private final Clock clock;

    /**
     * 기존 버퍼 — view_count 반영·{@link #getBuffered} 의 O(1) 조회원.
     * <p>
     * 값이 {@code AtomicLong} 이 아니라 {@code Long} 인 이유(M26 M-1): 증가와 "0 이면 제거"가 같은 키에
     * 대해 <b>원자적으로 상호배타</b>여야 한다. {@link ConcurrentHashMap#merge} /
     * {@link ConcurrentHashMap#computeIfPresent} 는 키 단위 락 안에서 실행되지만,
     * {@code computeIfAbsent(k, AtomicLong::new).incrementAndGet()} 은 증가가 락 <b>밖</b>에서 일어나
     * 제거와 겹치면 그 증가가 유실된다.
     */
    private final ConcurrentHashMap<Long, Long> buffer = new ConcurrentHashMap<>();

    /** 글별 × source 일별 롤업 버퍼(post_source_daily). 값 타입 근거는 {@link #buffer} 참조. */
    private final ConcurrentHashMap<PostSourceKey, Long> postSourceBuffer = new ConcurrentHashMap<>();

    /** 사이트 전체 × host 일별 롤업 버퍼(referrer_daily). 값 타입 근거는 {@link #buffer} 참조. */
    private final ConcurrentHashMap<ReferrerKey, Long> referrerBuffer = new ConcurrentHashMap<>();

    private volatile boolean running;

    /** @Autowired 명시 — 테스트용 Clock 생성자와 둘이라 컨테이너가 주입 대상을 고를 수 없다. */
    @Autowired
    public InMemoryCountingService(PostRepository postRepository) {
        this(postRepository, Clock.system(KST));
    }

    /** 테스트용 — 고정 {@link Clock} 주입(KST 자정 경계 귀속 검증). */
    InMemoryCountingService(PostRepository postRepository, Clock clock) {
        this.postRepository = postRepository;
        this.clock = clock;
    }

    /**
     * 조회 1건을 세 버퍼에 함께 반영한다. 세 증가가 원자적이지는 않으나(짧은 창에서 flush 가 끼어들면 한 건이
     * 두 주기로 나뉠 수 있다) 어느 버퍼도 증가를 잃지 않으므로 최종 합은 항상 정확하다.
     */
    @Override
    public void increment(long postId, Referrer referrer) {
        // 증가 시점에 날짜를 확정해 키에 박는다(M26-D3) — 이후 flush 가 언제 돌든 귀속일이 바뀌지 않는다.
        LocalDate day = LocalDate.now(clock);
        bump(buffer, postId);
        bump(postSourceBuffer, new PostSourceKey(postId, day, referrer.source()));
        bump(referrerBuffer, new ReferrerKey(day, referrer.host(), referrer.source()));
    }

    @Override
    public long getBuffered(long postId) {
        return buffer.getOrDefault(postId, 0L);
    }

    /**
     * 주기 플러시(60초). 각 키의 현재값을 {@code getAndSet(0)} 가 아니라 스냅샷 후 정확히 그만큼만
     * 차감(addAndGet(-snapshot))한다 — DB 반영하는 동안 들어온 새 증가분을 0 으로 덮어쓰지 않기 위함.
     * <p>
     * 반영 실패 시 <b>세 버퍼 모두</b> 차감을 건너뛰어 함께 재시도한다. 하나만 차감하면 조회수와 롤업이
     * 영구히 어긋난다(드리프트). 반영이 단일 트랜잭션이라 부분 커밋이 없다는 점이 이 전략의 전제다.
     */
    @Override
    @Scheduled(fixedDelay = FLUSH_INTERVAL_MS)
    public void flush() {
        Map<Long, Long> viewSnap = snapshot(buffer);
        Map<PostSourceKey, Long> srcSnap = snapshot(postSourceBuffer);
        Map<ReferrerKey, Long> refSnap = snapshot(referrerBuffer);
        if (viewSnap.isEmpty() && srcSnap.isEmpty() && refSnap.isEmpty()) {
            return;
        }
        try {
            postRepository.applyViewStats(viewSnap, srcSnap, refSnap)
                    .block(SHUTDOWN_FLUSH_TIMEOUT);
            subtract(buffer, viewSnap);
            subtract(postSourceBuffer, srcSnap);
            subtract(referrerBuffer, refSnap);
        } catch (RuntimeException ex) {
            // 셋 다 차감하지 않아 다음 주기에 함께 재시도된다(증가분 손실·드리프트 방지).
            log.warn("조회수/통계 플러시 실패 — 다음 주기에 재시도합니다. views={} src={} ref={}",
                    viewSnap.size(), srcSnap.size(), refSnap.size(), ex);
        }
    }

    @Override
    public void flushAll() {
        // 종료 경로 — 주기 플러시와 동일 로직(스냅샷→반영→차감). 한 번 호출.
        flush();
    }

    /** 키 단위 락 안에서 증가 — {@link #subtract} 의 제거와 원자적으로 상호배타(M-1). */
    private static <K> void bump(ConcurrentHashMap<K, Long> target, K key) {
        target.merge(key, 1L, Long::sum);
    }

    /** 현재 버퍼에서 양수인 키만 스냅샷으로 복사(반영 대상). */
    private static <K> Map<K, Long> snapshot(ConcurrentHashMap<K, Long> target) {
        Map<K, Long> snapshot = new HashMap<>();
        target.forEach((key, value) -> {
            if (value > 0L) {
                snapshot.put(key, value);
            }
        });
        return snapshot;
    }

    /**
     * 반영 완료한 스냅샷 양만큼만 차감하고, 0 이 되면 키를 제거한다(메모리 누수 방지).
     * <p>
     * {@code computeIfPresent} 는 키 단위 락 안에서 "읽기→차감→(0이면)제거"를 원자적으로 수행하므로
     * {@link #bump} 와 겹쳐도 증가가 유실되지 않는다 — 반영 중 +1 이 들어왔으면 {@code cur} 이 그만큼
     * 커져 있어 차감 후 잔량이 남고 제거되지 않는다.
     * <p>
     * 과거에는 {@code AtomicLong} 값을 {@code addAndGet(-applied)} 한 뒤 {@code remove(key, counter)} 로
     * 지웠는데, {@code AtomicLong} 이 {@code equals} 를 재정의하지 않아 그 remove 는 <b>동일성 비교</b>가
     * 되어 내부 값과 무관하게 항상 성공했다 — "그 사이 증가가 있었으면 유지된다"는 성립하지 않았고
     * 경쟁 시 조회가 조용히 유실됐다(M-1). 키가 희소한 롤업 버퍼는 매 flush 마다 0 에 도달해 이 경로를 탄다.
     * <p>
     * 키가 이미 없으면(=이론상 도달 불가) no-op — 음수 값을 새로 심지 않는다({@code merge} 와의 차이).
     */
    private static <K> void subtract(ConcurrentHashMap<K, Long> target, Map<K, Long> snapshot) {
        snapshot.forEach((key, applied) ->
                target.computeIfPresent(key, (k, cur) -> cur - applied <= 0L ? null : cur - applied));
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
