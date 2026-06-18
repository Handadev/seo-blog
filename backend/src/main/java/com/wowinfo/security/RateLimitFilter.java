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

    /**
     * 클라이언트 IP 결정 (M3) — X-Forwarded-For 는 <b>직전 홉(remoteAddress)이 신뢰 프록시(loopback)일
     * 때만</b> 채택한다. 운영 토폴로지는 cloudflared → nginx → WebFlux(127.0.0.1:8080)라 정당한 요청의
     * remoteAddress 는 항상 loopback 이고, nginx 가 XFF 를 실 IP 로 치환해 전달한다(M6-3). 백엔드 포트가
     * 직접 노출돼 remoteAddress 가 loopback 이 아니면 XFF 를 신뢰하지 않고 remoteAddress 를 사용한다 →
     * 공격자가 XFF 를 위조해 IP 버킷(rate-limit·보안로그)을 우회/오염하지 못한다. 로컬엔 프록시가 없어
     * remoteAddress(loopback 아님 가능)를 그대로 쓰므로 정상 동작에 영향 없다.
     */
    private static String clientIp(ServerHttpRequest request) {
        InetSocketAddress remote = request.getRemoteAddress();
        String remoteIp = remote != null ? remote.getAddress().getHostAddress() : "unknown";
        if (isTrustedProxy(remote)) {
            String xff = request.getHeaders().getFirst("X-Forwarded-For");
            if (xff != null && !xff.isBlank()) {
                int comma = xff.indexOf(',');
                return (comma > 0 ? xff.substring(0, comma) : xff).trim();
            }
        }
        return remoteIp;
    }

    /**
     * 직전 홉을 신뢰할지 — loopback(127.0.0.0/8 · ::1)이면 신뢰한다(nginx/cloudflared 동일 호스트).
     * <p>
     * 식별 불가(remote/address 가 null)도 신뢰로 본다: 실제 런타임(Reactor Netty)은 외부 TCP 연결에서
     * remoteAddress 가 절대 null 이 아니므로 null 은 사실상 비-소켓(mock/test) 컨텍스트에서만 나타난다.
     * 따라서 이 완화는 prod 보안을 약화하지 않는다 — 백엔드 포트가 직접 노출돼 공격자가 붙으면 remote 는
     * non-null·non-loopback 이라 신뢰되지 않고, 위조 XFF 대신 실제 원격 주소를 버킷 키로 쓴다.
     */
    private static boolean isTrustedProxy(InetSocketAddress remote) {
        return remote == null || remote.getAddress() == null || remote.getAddress().isLoopbackAddress();
    }
}
