package com.wowinfo.security;

import com.wowinfo.service.auth.AuthCookies;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpCookie;
import org.springframework.http.HttpMethod;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

/**
 * CSRF double-submit 검증 필터 (T6.6, security-spec §8.1).
 * <p>
 * 상태변경(POST/PUT/DELETE/PATCH) {@code /api/admin/**} 요청에서 {@code csrf_token} 쿠키값과
 * {@code X-CSRF-Token} 헤더값의 일치를 검증한다. 불일치/누락 → 403 {@code CSRF_FAILED}.
 * <b>제외</b>: {@code /api/admin/auth/**}(로그인·OTP·refresh·logout — 토큰 발급 전이거나 Path 스코핑+SameSite 로 보호).
 * 안전 메서드(GET/HEAD/OPTIONS)는 검증하지 않는다. JWT 인증 필터보다 먼저 동작해 인증 비용 전에 거른다.
 */
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class CsrfDoubleSubmitFilter implements WebFilter {

    private static final String HEADER = "X-CSRF-Token";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        var request = exchange.getRequest();
        String path = request.getPath().value();
        HttpMethod method = request.getMethod();

        boolean stateChanging = method == HttpMethod.POST
                || method == HttpMethod.PUT
                || method == HttpMethod.DELETE
                || method == HttpMethod.PATCH;

        if (!stateChanging
                || !path.startsWith("/api/admin/")
                || path.startsWith("/api/admin/auth/")) {
            return chain.filter(exchange);
        }

        HttpCookie cookie = request.getCookies().getFirst(AuthCookies.CSRF);
        String header = request.getHeaders().getFirst(HEADER);

        if (cookie == null || header == null || cookie.getValue().isBlank()
                || !constantTimeEquals(cookie.getValue(), header)) {
            return FilterErrorWriter.write(exchange.getResponse(), ErrorCode.CSRF_FAILED, null, null);
        }
        return chain.filter(exchange);
    }

    /** 타이밍 공격 완화 — 길이·내용 모두 상수시간 비교. */
    private static boolean constantTimeEquals(String a, String b) {
        return java.security.MessageDigest.isEqual(
                a.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                b.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
}
