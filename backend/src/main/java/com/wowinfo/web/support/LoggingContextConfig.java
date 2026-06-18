package com.wowinfo.web.support;

import io.micrometer.context.ContextRegistry;
import jakarta.annotation.PostConstruct;
import org.slf4j.MDC;
import org.springframework.context.annotation.Configuration;
import reactor.core.publisher.Hooks;

/**
 * reqId 의 Reactor Context ↔ MDC 자동 전파 설정.
 * <p>
 * WebFlux 는 연산자마다 스레드를 옮길 수 있어 ThreadLocal 인 MDC 가 끊긴다. Reactor 의 자동 컨텍스트 전파를
 * 켜고({@code Hooks.enableAutomaticContextPropagation()}), {@link RequestIdWebFilter#REQ_ID} 키를 MDC 에
 * 싣고/내리는 {@code ThreadLocalAccessor} 를 등록하면, 다운스트림 어디서 로그를 찍어도 {@code %X{reqId}} 가
 * 채워진다. 요청 컨텍스트가 없는 곳(@Scheduled 등)에선 비어 있다(정상).
 */
@Configuration
public class LoggingContextConfig {

    @PostConstruct
    void enableReqIdPropagation() {
        Hooks.enableAutomaticContextPropagation();
        ContextRegistry.getInstance().registerThreadLocalAccessor(
                RequestIdWebFilter.REQ_ID,
                () -> MDC.get(RequestIdWebFilter.REQ_ID),
                value -> MDC.put(RequestIdWebFilter.REQ_ID, value),
                () -> MDC.remove(RequestIdWebFilter.REQ_ID));
    }
}
