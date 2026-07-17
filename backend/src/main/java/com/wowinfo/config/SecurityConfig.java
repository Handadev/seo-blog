package com.wowinfo.config;

import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.security.AuthProperties;
import com.wowinfo.security.CsrfDoubleSubmitFilter;
import com.wowinfo.security.JwtAuthenticationFilter;
import com.wowinfo.security.RateLimitFilter;
import com.wowinfo.service.auth.RateLimitService;
import com.wowinfo.service.auth.SecurityLogService;
import com.wowinfo.service.auth.TokenService;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.SecurityWebFiltersOrder;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.authorization.HttpStatusServerAccessDeniedHandler;
import org.springframework.security.web.server.authentication.HttpStatusServerEntryPoint;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsConfigurationSource;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * 보안 설정 (M6 T6.6, security-spec §4 권한 매트릭스 · §8.1 CSRF).
 * <p>
 * <b>인증</b>: Access 토큰(httpOnly 쿠키)을 {@link JwtAuthenticationFilter} 가 AUTHENTICATION 위치에서 검증해
 * SecurityContext 를 채운다. <b>인가</b>: authorizeExchange 가 경로·메서드·role 로 강제(권위는 항상 백엔드).
 * <b>CSRF</b>: double-submit({@link CsrfDoubleSubmitFilter}) — 상태변경 /api/admin/**(auth 제외)에 쿠키==헤더 검증.
 * <b>rate limit</b>: {@link RateLimitFilter} — login/otp/otp-setup IP throttle.
 * <p>
 * 공개 GET·view POST 는 permitAll 유지(M2/M5). 미인증 보호 경로는 401, 권한 부족은 403(JSON 단일 포맷).
 * 인증 진입점/접근거부 핸들러를 401/403 status 만 세팅하도록 두면 본문은 {@code GlobalExceptionHandler}·필터가 맡는다.
 */
@Configuration
@EnableWebFluxSecurity
@EnableConfigurationProperties(AuthProperties.class)
public class SecurityConfig {

    private static final String EDITOR = AdminRole.EDITOR.name();
    private static final String SUPER_ADMIN = AdminRole.SUPER_ADMIN.name();

    private final Environment environment;

    public SecurityConfig(Environment environment) {
        this.environment = environment;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        // BCrypt cost=10 — 시드 해시($2a$10$…)와 정합(data-model §4.2).
        return new BCryptPasswordEncoder(10);
    }

    @Bean
    public JwtAuthenticationFilter jwtAuthenticationFilter(TokenService tokenService) {
        return new JwtAuthenticationFilter(tokenService);
    }

    @Bean
    public CsrfDoubleSubmitFilter csrfDoubleSubmitFilter() {
        return new CsrfDoubleSubmitFilter();
    }

    @Bean
    public RateLimitFilter rateLimitFilter(RateLimitService rateLimit, SecurityLogService securityLog) {
        return new RateLimitFilter(rateLimit, securityLog);
    }

    @Bean
    public SecurityWebFilterChain securityWebFilterChain(ServerHttpSecurity http,
                                                         JwtAuthenticationFilter jwtFilter,
                                                         CsrfDoubleSubmitFilter csrfFilter,
                                                         RateLimitFilter rateLimitFilter) {
        return http
                // CSRF 는 자체 double-submit 필터로 구현(Spring 기본 CSRF 비활성).
                .csrf(ServerHttpSecurity.CsrfSpec::disable)
                .httpBasic(ServerHttpSecurity.HttpBasicSpec::disable)
                .formLogin(ServerHttpSecurity.FormLoginSpec::disable)
                .logout(ServerHttpSecurity.LogoutSpec::disable)
                .cors(cors -> {
                    CorsConfigurationSource source = corsConfigurationSource();
                    if (source != null) {
                        cors.configurationSource(source);
                    } else {
                        cors.disable();
                    }
                })
                // 미인증 → 401, 권한부족 → 403 (status 만; 본문 포맷은 컨트롤러/필터 경로에서).
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(new HttpStatusServerEntryPoint(HttpStatus.UNAUTHORIZED))
                        .accessDeniedHandler(new HttpStatusServerAccessDeniedHandler(HttpStatus.FORBIDDEN)))
                // rate limit(인증 전) → CSRF → JWT 인증 순으로 보안 체인에 삽입.
                .addFilterAt(rateLimitFilter, SecurityWebFiltersOrder.HTTP_HEADERS_WRITER)
                .addFilterAt(csrfFilter, SecurityWebFiltersOrder.CSRF)
                .addFilterAt(jwtFilter, SecurityWebFiltersOrder.AUTHENTICATION)
                .authorizeExchange(exchange -> exchange
                        // ── 공개 읽기 GET (M2) ──
                        .pathMatchers(HttpMethod.GET, "/api/posts/**", "/api/categories", "/api/tags",
                                "/api/search", "/api/home-layout", "/api/theme", "/api/redirects/**",
                                // 리뷰 허브 데이터(M22) — 발행 리뷰 보유 카테고리 — 무인증 GET.
                                "/api/reviews/**",
                                // 공개 푸터·페이지(M20.3) — 무인증 GET.
                                "/api/footer", "/api/pages/**").permitAll()
                        // 조회수 기록 POST (M5) — 무인증.
                        .pathMatchers(HttpMethod.POST, "/api/posts/*/view").permitAll()
                        // 업로드 정적 서빙(개발) — 무인증 GET.
                        .pathMatchers(HttpMethod.GET, "/uploads/**").permitAll()
                        // 헬스/문서.
                        .pathMatchers("/actuator/health/**", "/actuator/info").permitAll()
                        .pathMatchers("/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**", "/webjars/**").permitAll()
                        // ── 인증 플로우 자체(무인증) ──
                        .pathMatchers("/api/admin/auth/login", "/api/admin/auth/otp",
                                "/api/admin/auth/otp/setup", "/api/admin/auth/refresh").permitAll()
                        // logout 은 인증 필요(현재 세션 폐기).
                        .pathMatchers("/api/admin/auth/logout").authenticated()
                        // ── SUPER_ADMIN 전용 (security-spec §4.1) ──
                        // orphan 미디어 GC(M14)는 파괴적이라 미디어 라이브러리(EDITOR↑)보다 강한 SUPER_ADMIN 라인으로
                        // 분리하고, 더 일반적인 /media/** 규칙보다 먼저 둬 우선 매칭시킨다.
                        .pathMatchers("/api/admin/media/gc", "/api/admin/media/gc/**")
                        .hasRole(SUPER_ADMIN)
                        .pathMatchers("/api/admin/users/**", "/api/admin/categories/**", "/api/admin/tags/**",
                                "/api/admin/settings/**", "/api/admin/home-layout/**", "/api/admin/theme/**",
                                // 조회수 통계(M26-D9) — 운영자 1인 전용 지표, EDITOR 미노출.
                                "/api/admin/stats/**")
                        .hasRole(SUPER_ADMIN)
                        // ── EDITOR 이상: 글 CRUD·업로드·미디어 라이브러리(M13)·페이지/푸터(M20.3)·본인 계정 ──
                        .pathMatchers("/api/admin/posts/**", "/api/admin/upload/**",
                                "/api/admin/media/**", "/api/admin/pages/**", "/api/admin/footer/**",
                                "/api/admin/me/**")
                        .hasAnyRole(EDITOR, SUPER_ADMIN)
                        // 그 외 /api/admin/** 는 최소 인증.
                        .pathMatchers("/api/admin/**").authenticated()
                        // 비-API 자원(공개 GET 위주)은 통과 — 권위 검증은 위 규칙들이 담당.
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
        config.setAllowedHeaders(List.of("Content-Type"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/posts/*/view", config);
        return source;
    }
}
