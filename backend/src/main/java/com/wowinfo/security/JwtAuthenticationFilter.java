package com.wowinfo.security;

import com.wowinfo.service.auth.AuthCookies;
import com.wowinfo.service.auth.TokenService;
import org.springframework.http.HttpCookie;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.util.List;

/**
 * Access 토큰 인증 필터 (T6.1·T6.6, security-spec §3.4 — 백엔드 권위 검증).
 * <p>
 * {@code access_token} httpOnly 쿠키를 읽어 {@link TokenService} 로 서명·만료·typ 검증 후, 성공 시
 * {@link AuthPrincipal} 과 {@code ROLE_{role}} 권한을 담은 인증을 SecurityContext 에 채운다. 인가 판단
 * (authorizeExchange·권한 매트릭스)은 이 컨텍스트를 근거로 Spring Security 가 수행한다. 토큰이 없거나
 * 무효면 익명으로 통과시키고, 보호 경로에서 {@code authorizeExchange} 가 401 로 거른다.
 * <p>
 * 전역 {@code @Component} 가 아니라 {@code SecurityConfig} 가 {@code SecurityWebFiltersOrder.AUTHENTICATION}
 * 위치에 직접 끼운다 — 인가 판단 전에 SecurityContext 가 채워지도록 보장.
 */
public class JwtAuthenticationFilter implements WebFilter {

    private final TokenService tokenService;

    public JwtAuthenticationFilter(TokenService tokenService) {
        this.tokenService = tokenService;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        HttpCookie cookie = exchange.getRequest().getCookies().getFirst(AuthCookies.ACCESS);
        if (cookie == null || cookie.getValue().isBlank()) {
            return chain.filter(exchange);
        }
        return tokenService.parseAccess(cookie.getValue())
                .map(principal -> {
                    var authority = new SimpleGrantedAuthority("ROLE_" + principal.role().name());
                    var auth = new UsernamePasswordAuthenticationToken(principal, null, List.of(authority));
                    return chain.filter(exchange)
                            .contextWrite(ReactiveSecurityContextHolder.withSecurityContext(
                                    Mono.just(new SecurityContextImpl(auth))));
                })
                // 무효 토큰은 익명으로 통과(보호 경로는 authorizeExchange 가 401).
                .orElseGet(() -> chain.filter(exchange));
    }
}
