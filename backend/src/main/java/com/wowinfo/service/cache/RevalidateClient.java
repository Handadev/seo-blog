package com.wowinfo.service.cache;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Next.js revalidate webhook 발신 클라이언트 (seo-rendering §6.2 ①).
 * <p>
 * {@code app.cache.revalidate-url}(기본 {@code http://localhost:3000/api/revalidate})로 시크릿 토큰 헤더
 * ({@code X-Revalidate-Secret})를 붙여 POST 한다. 내부망 전용(I-9) — 외부 비노출은 nginx 라우팅으로 보장.
 * <p>
 * <b>장애 격리</b>: 호출 실패(연결/타임아웃/4xx·5xx)는 로깅 후 {@code Mono.empty()} 로 흡수해 저장
 * 트랜잭션을 실패시키지 않는다. 시간기반 fallback revalidate 가 누락분의 안전망(seo-rendering §6.3).
 */
@Component
public class RevalidateClient {

    private static final Logger log = LoggerFactory.getLogger(RevalidateClient.class);

    /** webhook 호출 타임아웃 — 무효화가 느려도 저장 응답을 오래 막지 않도록 상한. */
    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final WebClient webClient;
    private final String secret;

    public RevalidateClient(@Value("${app.cache.revalidate-url:http://localhost:3000/api/revalidate}") String url,
                            @Value("${app.cache.revalidate-secret:}") String secret) {
        // WebClient.Builder 빈 주입에 의존하지 않고 직접 생성한다 — 컨텍스트 종류에 따라
        // WebClientAutoConfiguration 이 backoff 해 빌더 빈이 없을 수 있어 부팅 실패를 유발하기 때문(팀 합의).
        this.webClient = WebClient.builder().baseUrl(url).build();
        this.secret = secret;
    }

    /**
     * revalidate webhook 호출. body 는 {@code {tags:[...], paths:[...]}} — Next 수신부가 각각
     * revalidateTag / revalidatePath 한다.
     *
     * @param tags  무효화할 fetch 태그(예: posts, post:{slug}, theme)
     * @param paths 무효화할 경로(예: /, /posts/{slug}, /category/{slug}). 전체 무효화는 "/" + layout 플래그
     * @param layout true 면 루트 레이아웃 단위 전체 무효화 요청(revalidatePath('/', 'layout'))
     */
    public Mono<Void> revalidate(List<String> tags, List<String> paths, boolean layout) {
        Map<String, Object> body = Map.of(
                "tags", tags,
                "paths", paths,
                "layout", layout);
        return webClient.post()
                .header("X-Revalidate-Secret", secret)
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(body)
                .retrieve()
                .toBodilessEntity()
                .timeout(TIMEOUT)
                .doOnError(ex -> log.warn("revalidate webhook 호출 실패(무시·fallback 의존): tags={} paths={}",
                        tags, paths, ex))
                .onErrorResume(ex -> Mono.empty())
                .then();
    }
}
