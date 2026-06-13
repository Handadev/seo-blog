package com.wowinfo.service.schedule;

import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.repository.ScheduledPublishRepository;
import com.wowinfo.service.cache.CacheInvalidationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * 예약 발행 스케줄러 (T6.13, base_concept D-6 / X-29) — 단일 인스턴스 전제(D-5).
 * <p>
 * 1분 주기로 발행 도래한 예약 글({@code status='DRAFT' AND published_at <= now()})을 {@code PUBLISHED} 로
 * 전환하고, 글별 캐시 무효화({@link CacheInvalidationService#onPostMutated})를 재사용한다. 기동 직후
 * {@link ApplicationReadyEvent} 에서 1회 즉시 실행해 다운타임 동안 밀린 예약을 일괄 복구한다(미스파이어 복구).
 * <p>
 * 전환은 조건절에 {@code status='DRAFT'} 를 유지하는 {@code markPublished} 로 수행해, 실제 갱신된 글에만
 * 캐시 무효화를 발사한다(이미 전환된 글 재무효화 방지). 무효화 실패는 발행을 되돌리지 않는다(장애 격리는
 * CacheInvalidationService 가 보장).
 */
@Service
public class ScheduledPublishService {

    private static final Logger log = LoggerFactory.getLogger(ScheduledPublishService.class);

    /** 폴링 주기(ms) — 1분. 예약 시각 도래 ±1분 내 공개. */
    static final long POLL_INTERVAL_MS = 60_000L;

    private final ScheduledPublishRepository repository;
    private final CategoryRepository categoryRepository;
    private final CacheInvalidationService cacheInvalidationService;

    public ScheduledPublishService(ScheduledPublishRepository repository,
                                   CategoryRepository categoryRepository,
                                   CacheInvalidationService cacheInvalidationService) {
        this.repository = repository;
        this.categoryRepository = categoryRepository;
        this.cacheInvalidationService = cacheInvalidationService;
    }

    /** 기동 시 1회 — 다운타임 동안 도래한 예약 일괄 발행(미스파이어 복구, X-29). */
    @EventListener(ApplicationReadyEvent.class)
    public void publishDueOnStartup() {
        publishDue()
                .doOnError(ex -> log.warn("기동 예약 발행 복구 실패", ex))
                .onErrorComplete()
                .subscribe(count -> {
                    if (count > 0) {
                        log.info("기동 시 밀린 예약 {}건 발행 완료", count);
                    }
                });
    }

    /** 1분 주기 폴링 — 도래한 예약 발행. 이전 실행 종료 후 60초 뒤 시작(fixedDelay)으로 겹침 방지. */
    @Scheduled(fixedDelay = POLL_INTERVAL_MS)
    public void poll() {
        publishDue()
                .doOnError(ex -> log.warn("예약 발행 폴링 실패 — 다음 주기 재시도", ex))
                .onErrorComplete()
                .subscribe(count -> {
                    if (count > 0) {
                        log.info("예약 발행 {}건 처리", count);
                    }
                });
    }

    /**
     * 도래한 예약 글을 발행하고 발행 건수를 반환한다. 글마다 순차 처리(전환 → 성공 시에만 캐시 무효화).
     * 빈 결과면 0. 조회/전환은 reactive, 외부 무효화는 글단위로 then 연결.
     */
    Mono<Long> publishDue() {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        return repository.findDue(now)
                .concatMap(post -> publishOne(post, now))
                .reduce(0L, Long::sum);
    }

    /** 단건 발행 — markPublished 가 실제 갱신(1)했을 때만 캐시 무효화하고 1 을 방출, 아니면 0. */
    private Mono<Long> publishOne(Post post, OffsetDateTime now) {
        return repository.markPublished(post.getId(), now)
                .flatMap(updated -> {
                    if (updated == null || updated == 0L) {
                        return Mono.just(0L);
                    }
                    return invalidate(post).thenReturn(1L);
                });
    }

    /** 발행된 글의 카테고리 slug 를 조회해 글단위 캐시 무효화를 발사(카테고리 없으면 null). */
    private Mono<Void> invalidate(Post post) {
        Mono<String> categorySlug = post.getCategoryId() == null
                ? Mono.just("")
                : categoryRepository.findById(post.getCategoryId())
                        .map(Category::getSlug)
                        .defaultIfEmpty("");
        return categorySlug.flatMap(slug -> cacheInvalidationService.onPostMutated(
                post.getSlug(),
                slug.isBlank() ? null : slug,
                null,
                false));
    }
}
