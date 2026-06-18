package com.wowinfo.web.support;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.util.UUID;

/**
 * 요청 상관 ID(reqId) 부여 — 로그에서 한 요청의 여러 줄을 묶기 위함.
 * <p>
 * 가장 먼저(HIGHEST_PRECEDENCE) 실행해 reqId 를 Reactor Context 에 넣는다. WebFlux 는 스레드 홉으로 MDC 가
 * 끊기므로, {@link LoggingContextConfig} 가 {@code Hooks.enableAutomaticContextPropagation()} + MDC
 * {@code ThreadLocalAccessor} 로 Context↔MDC 를 자동 전파한다 → 다운스트림(컨트롤러·서비스·보안필터) 로그의
 * {@code %X{reqId}} 가 채워진다. 외부에서 들어온 추적 ID(X-Request-Id / Cloudflare CF-Ray)가 있으면 재사용한다.
 * 응답 헤더 {@code X-Request-Id} 로도 돌려줘 클라이언트·엣지 로그와 대조할 수 있게 한다.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdWebFilter implements WebFilter {

    /** Reactor Context · MDC 공통 키. logback 패턴의 %X{reqId} 와 일치해야 한다. */
    public static final String REQ_ID = "reqId";

    private static final String HEADER = "X-Request-Id";
    private static final String CF_RAY = "CF-Ray";
    private static final int MAX_LEN = 36;

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        String id = resolveId(exchange);
        exchange.getResponse().getHeaders().set(HEADER, id);
        return chain.filter(exchange)
                .contextWrite(ctx -> ctx.put(REQ_ID, id));
    }

    /** 외부 추적 ID(X-Request-Id → CF-Ray) 우선 재사용, 없으면 8자 무작위. 과도 길이는 절단(로그 가독성). */
    private static String resolveId(ServerWebExchange exchange) {
        String incoming = exchange.getRequest().getHeaders().getFirst(HEADER);
        if (incoming == null || incoming.isBlank()) {
            incoming = exchange.getRequest().getHeaders().getFirst(CF_RAY);
        }
        if (incoming != null && !incoming.isBlank()) {
            String trimmed = incoming.trim();
            return trimmed.length() > MAX_LEN ? trimmed.substring(0, MAX_LEN) : trimmed;
        }
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
