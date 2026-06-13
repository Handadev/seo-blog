package com.wowinfo.security;

import com.wowinfo.service.auth.RateLimitService;
import com.wowinfo.service.auth.SecurityLogService;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;

/**
 * IP 단위 rate limit 필터 (T6.5, security-spec §5.1). 대상: login / otp / otp-setup(POST).
 * <p>
 * 초과 시 429 {@code RATE_LIMITED} + {@code Retry-After}. login 과 otp(검증·setup)은 별도 버킷. IP 는
 * X-Forwarded-For(엣지/nginx 프록시 환경) 우선, 없으면 원격 주소. CSRF 필터보다 먼저(인증·CSRF 비용 전 차단).
 */
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
public class RateLimitFilter implements WebFilter {

    private static final String LOGIN = "/api/admin/auth/login";
    private static final String OTP = "/api/admin/auth/otp";
    private static final String OTP_SETUP = "/api/admin/auth/otp/setup";

    private final RateLimitService rateLimit;
    private final SecurityLogService securityLog;

    public RateLimitFilter(RateLimitService rateLimit, SecurityLogService securityLog) {
        this.rateLimit = rateLimit;
        this.securityLog = securityLog;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        if (request.getMethod() != HttpMethod.POST) {
            return chain.filter(exchange);
        }
        String path = request.getPath().value();
        String ip = clientIp(request);

        RateLimitService.Result result;
        String bucket;
        if (LOGIN.equals(path)) {
            bucket = "login";
            result = rateLimit.checkLogin(ip);
        } else if (OTP.equals(path) || OTP_SETUP.equals(path)) {
            bucket = "otp";
            result = rateLimit.checkOtp(ip);
        } else {
            return chain.filter(exchange);
        }

        if (result.allowed()) {
            return chain.filter(exchange);
        }
        securityLog.rateLimited(bucket, ip);
        return FilterErrorWriter.write(exchange.getResponse(),
                ErrorCode.RATE_LIMITED, null, result.retryAfterSeconds());
    }

    private static String clientIp(ServerHttpRequest request) {
        String xff = request.getHeaders().getFirst("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            int comma = xff.indexOf(',');
            return (comma > 0 ? xff.substring(0, comma) : xff).trim();
        }
        InetSocketAddress remote = request.getRemoteAddress();
        return remote != null ? remote.getAddress().getHostAddress() : "unknown";
    }
}
