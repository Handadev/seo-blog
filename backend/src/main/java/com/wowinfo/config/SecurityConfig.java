package com.wowinfo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsConfigurationSource;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * M0 임시 보안 설정 — 공개 GET 무인증 통과(permitAll).
 * <p>
 * 정밀 인가(RBAC 권한 매트릭스 / CSRF double-submit / JWT 인증 필터)는 M6(T6.1·T6.6)에서 구현한다.
 * 지금은 formLogin/httpBasic 기본 화면을 끄고, 모든 요청을 임시 허용한다.
 * <p>
 * M5: 조회수 기록 {@code POST /api/posts/{slug}/view} 를 무인증 허용한다. dev 검증용으로 local 프로파일에서만
 * {@code localhost:3000}(Next 개발 서버)의 cross-origin view POST 를 CORS 허용한다 — prod 는 nginx
 * same-origin 이라 CORS 가 필요 없어 비활성(무해).
 *
 * 참조: security-spec §4(권한 매트릭스), api-spec §4.3, tasks T0.2·T5.2 AC.
 */
@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    private final Environment environment;

    public SecurityConfig(Environment environment) {
        this.environment = environment;
    }

    @Bean
    public SecurityWebFilterChain securityWebFilterChain(ServerHttpSecurity http) {
        return http
                // CSRF는 M6에서 double-submit 토큰 방식으로 별도 구현한다.
                .csrf(ServerHttpSecurity.CsrfSpec::disable)
                .httpBasic(ServerHttpSecurity.HttpBasicSpec::disable)
                .formLogin(ServerHttpSecurity.FormLoginSpec::disable)
                .logout(ServerHttpSecurity.LogoutSpec::disable)
                // dev(local)에서만 localhost:3000 → 8080 view POST 를 위한 CORS 활성. prod 는 source 가 null → 비활성.
                .cors(cors -> {
                    CorsConfigurationSource source = corsConfigurationSource();
                    if (source != null) {
                        cors.configurationSource(source);
                    } else {
                        cors.disable();
                    }
                })
                .authorizeExchange(exchange -> exchange
                        // 공개 읽기 GET — 무인증 통과 (M2 공개 API)
                        .pathMatchers(HttpMethod.GET, "/api/**").permitAll()
                        // 조회수 기록 — 무인증 POST (M5, api-spec §4.3)
                        .pathMatchers(HttpMethod.POST, "/api/posts/*/view").permitAll()
                        // 헬스/문서 엔드포인트
                        .pathMatchers("/actuator/health/**", "/actuator/info").permitAll()
                        .pathMatchers("/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**", "/webjars/**").permitAll()
                        // M0: 나머지도 임시 허용. M6에서 /api/admin/** 인증·인가로 좁힌다.
                        .anyExchange().permitAll())
                .build();
    }

    /**
     * local 프로파일에서만 view POST 경로에 한해 {@code localhost:3000} cross-origin 을 허용한다.
     * prod·test 등에서는 {@code null} 을 반환해 CORS 를 끈다(same-origin 전제).
     */
    private CorsConfigurationSource corsConfigurationSource() {
        boolean local = List.of(environment.getActiveProfiles()).contains("local");
        if (!local) {
            return null;
        }
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of("http://localhost:3000"));
        config.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
        // view POST 는 JSON 바디가 없어도 preflight 가 Content-Type 만 요구 — 와일드카드 대신 명시(L-1).
        config.setAllowedHeaders(List.of("Content-Type"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/posts/*/view", config);
        return source;
    }
}
