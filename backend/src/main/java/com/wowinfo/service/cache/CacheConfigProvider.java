package com.wowinfo.service.cache;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.web.dto.admin.settings.CacheConfig;
import com.wowinfo.web.support.CacheControlHeaders;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

/**
 * {@code cache_config}(콘텐츠·인기순위 캐시 TTL) 를 읽어 {@link CacheControlHeaders} 스냅샷을 갱신한다.
 * <p>
 * 공개 GET 응답마다 DB 를 조회하지 않도록, 기동 직후·주기(60s)로만 읽어 volatile 스냅샷을 채운다.
 * TTL 설정 변경의 반영은 최대 60초 지연되지만(캐시 설정 자체라 무해), {@link #refresh()} 를 설정 저장
 * 시 직접 호출하면 즉시 반영할 수도 있다(현재는 주기 갱신으로 충분). 읽기 실패는 흡수(기존 스냅샷 유지).
 */
@Component
public class CacheConfigProvider {

    private static final Logger log = LoggerFactory.getLogger(CacheConfigProvider.class);
    private static final String KEY_CACHE_CONFIG = "cache_config";

    private final SiteSettingRepository siteSettingRepository;
    private final ObjectMapper objectMapper;

    public CacheConfigProvider(SiteSettingRepository siteSettingRepository, ObjectMapper r2dbcObjectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.objectMapper = r2dbcObjectMapper;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onReady() {
        refresh().subscribe();
    }

    @Scheduled(fixedDelayString = "${app.cache.config-refresh-ms:60000}")
    public void scheduledRefresh() {
        refresh().subscribe();
    }

    /** cache_config 를 읽어 CacheControlHeaders 스냅샷을 갱신한다(실패 시 기존 유지). */
    public Mono<Void> refresh() {
        return siteSettingRepository.findById(KEY_CACHE_CONFIG)
                .map(setting -> {
                    try {
                        CacheConfig parsed = setting.getValue() == null
                                ? CacheConfig.DEFAULT
                                : objectMapper.readValue(setting.getValue().asArray(), CacheConfig.class);
                        return parsed.withDefaults();
                    } catch (Exception e) {
                        log.warn("cache_config 파싱 실패 — 기본값 유지", e);
                        return CacheConfig.DEFAULT;
                    }
                })
                .defaultIfEmpty(CacheConfig.DEFAULT)
                .doOnNext(cfg -> CacheControlHeaders.update(cfg.postMaxAge(), cfg.rankingMaxAge()))
                .onErrorResume(e -> {
                    log.warn("cache_config 조회 실패 — 기존 스냅샷 유지", e);
                    return Mono.empty();
                })
                .then();
    }
}
