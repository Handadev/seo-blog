package com.wowinfo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.web.server.SecurityWebFilterChain;

/**
 * M0 임시 보안 설정 — 공개 GET 무인증 통과(permitAll).
 * <p>
 * 정밀 인가(RBAC 권한 매트릭스 / CSRF double-submit / JWT 인증 필터)는 M6(T6.1·T6.6)에서 구현한다.
 * 지금은 formLogin/httpBasic 기본 화면을 끄고, 모든 요청을 임시 허용한다.
 *
 * 참조: security-spec §4(권한 매트릭스), tasks T0.2 AC.
 */
@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    public SecurityWebFilterChain securityWebFilterChain(ServerHttpSecurity http) {
        return http
                // CSRF는 M6에서 double-submit 토큰 방식으로 별도 구현한다.
                .csrf(ServerHttpSecurity.CsrfSpec::disable)
                .httpBasic(ServerHttpSecurity.HttpBasicSpec::disable)
                .formLogin(ServerHttpSecurity.FormLoginSpec::disable)
                .logout(ServerHttpSecurity.LogoutSpec::disable)
                .authorizeExchange(exchange -> exchange
                        // 공개 읽기 GET — 무인증 통과 (M2 공개 API)
                        .pathMatchers(HttpMethod.GET, "/api/**").permitAll()
                        // 헬스/문서 엔드포인트
                        .pathMatchers("/actuator/health/**", "/actuator/info").permitAll()
                        .pathMatchers("/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**", "/webjars/**").permitAll()
                        // M0: 나머지도 임시 허용. M6에서 /api/admin/** 인증·인가로 좁힌다.
                        .anyExchange().permitAll())
                .build();
    }
}
