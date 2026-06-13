package com.wowinfo.service.cache;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Cloudflare 엣지 캐시 purge 클라이언트 (seo-rendering §6.2 ②, api-spec §6.1).
 * <p>
 * {@code app.cache.cloudflare.enabled=false}(개발 기본)면 모든 호출을 즉시 no-op 으로 흘린다. 활성 시
 * {@code POST https://api.cloudflare.com/client/v4/zones/{zoneId}/purge_cache} 를 Bearer 토큰으로 호출한다.
 * <b>글단위 URL 퍼지 우선</b>(과도한 전체 purge 지양) — 전체 purge 는 테마/설정 등 전역 변경에만.
 * <p>
 * <b>장애 격리</b>: 실패는 로깅 후 흡수(저장 트랜잭션 비실패).
 */
@Component
public class CloudflarePurgeClient {

    private static final Logger log = LoggerFactory.getLogger(CloudflarePurgeClient.class);

    private static final String API_BASE = "https://api.cloudflare.com/client/v4";
    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final WebClient webClient;
    private final boolean enabled;
    private final String apiToken;
    private final String zoneId;

    public CloudflarePurgeClient(@Value("${app.cache.cloudflare.enabled:false}") boolean enabled,
                                 @Value("${app.cache.cloudflare.api-token:}") String apiToken,
                                 @Value("${app.cache.cloudflare.zone-id:}") String zoneId) {
        // WebClient.Builder 빈 주입에 의존하지 않고 직접 생성(부팅 실패 회피 — RevalidateClient 와 동일 이유).
        this.webClient = WebClient.builder().baseUrl(API_BASE).build();
        this.enabled = enabled;
        this.apiToken = apiToken;
        this.zoneId = zoneId;
    }

    /** 지정 URL 목록 글단위 purge. enabled=false 거나 zone/token 미설정이면 no-op. */
    public Mono<Void> purgeUrls(List<String> urls) {
        if (!isConfigured() || urls == null || urls.isEmpty()) {
            return Mono.empty();
        }
        return purge(Map.of("files", urls), "urls=" + urls.size());
    }

    /** zone 전체 purge — 전역 변경(테마/설정)에만. enabled=false 면 no-op. */
    public Mono<Void> purgeEverything() {
        if (!isConfigured()) {
            return Mono.empty();
        }
        return purge(Map.of("purge_everything", true), "everything");
    }

    private boolean isConfigured() {
        return enabled && !apiToken.isBlank() && !zoneId.isBlank();
    }

    private Mono<Void> purge(Map<String, Object> body, String desc) {
        return webClient.post()
                .uri("/zones/{zoneId}/purge_cache", zoneId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + apiToken)
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(body)
                .retrieve()
                .toBodilessEntity()
                .timeout(TIMEOUT)
                .doOnError(ex -> log.warn("Cloudflare purge 실패(무시): {}", desc, ex))
                .onErrorResume(ex -> Mono.empty())
                .then();
    }
}
