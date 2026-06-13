package com.wowinfo.web;

import com.wowinfo.service.auth.AuthCookies;
import com.wowinfo.service.auth.AuthService;
import com.wowinfo.service.auth.IssuedSession;
import com.wowinfo.service.auth.TokenService;
import com.wowinfo.web.dto.auth.AuthUserResponse;
import com.wowinfo.web.dto.auth.LoginRequest;
import com.wowinfo.web.dto.auth.LoginResponse;
import com.wowinfo.web.dto.auth.OtpSetupResponse;
import com.wowinfo.web.dto.auth.OtpVerifyRequest;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import jakarta.validation.Valid;
import org.springframework.http.HttpCookie;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.util.Map;

/**
 * 관리자 인증 API (api-spec §3, T6.2·T6.3·T6.4). 전부 무인증 접근(로그인 플로우 자체).
 * <p>
 * login → otp/setup → otp(검증·JWT 발급) → refresh(회전) → logout. 토큰은 전부 httpOnly 쿠키로 발급/삭제하며,
 * 응답 body 에는 토큰 원문을 절대 싣지 않는다. rate limit·CSRF 면제는 SecurityConfig/필터에서 처리.
 */
@RestController
@RequestMapping("/api/admin/auth")
public class AdminAuthController {

    private final AuthService authService;
    private final TokenService tokenService;
    private final AuthCookies cookies;

    public AdminAuthController(AuthService authService, TokenService tokenService, AuthCookies cookies) {
        this.authService = authService;
        this.tokenService = tokenService;
        this.cookies = cookies;
    }

    /** 1차 — 아이디/비번 → otp_pending 쿠키 + {otpPending,setupRequired}. */
    @PostMapping("/login")
    public Mono<ResponseEntity<LoginResponse>> login(@Valid @RequestBody LoginRequest req,
                                                     ServerWebExchange exchange) {
        return authService.login(req.username(), req.password(), clientIp(exchange))
                .map(outcome -> ResponseEntity.ok()
                        .header(HttpHeaders.CACHE_CONTROL, "no-store")
                        .header(HttpHeaders.SET_COOKIE, cookies.otpPending(outcome.otpPendingToken()).toString())
                        .body(outcome.body()));
    }

    /** OTP 등록 시작 — secret + provisioning URI. 유효 otp_pending 쿠키(setupRequired) 필요. */
    @PostMapping("/otp/setup")
    public Mono<ResponseEntity<OtpSetupResponse>> otpSetup(ServerWebExchange exchange) {
        TokenService.OtpPending pending = requireOtpPending(exchange);
        return authService.otpSetup(pending.adminUserId())
                .map(body -> ResponseEntity.ok()
                        .header(HttpHeaders.CACHE_CONTROL, "no-store")
                        .body(body));
    }

    /** 2차 — TOTP 검증 → Access/Refresh/CSRF 쿠키 발급 + otp_pending 소각·삭제 + {user}. */
    @PostMapping("/otp")
    public Mono<ResponseEntity<Map<String, AuthUserResponse>>> otpVerify(@Valid @RequestBody OtpVerifyRequest req,
                                                                         ServerWebExchange exchange) {
        TokenService.OtpPending pending = requireOtpPending(exchange);
        return authService.otpVerify(pending, req.code(), clientIp(exchange))
                .map(session -> sessionResponse(session, true));
    }

    /** refresh 회전 — refresh_token 쿠키(Path 스코핑) 필요. 새 Access/Refresh/CSRF 발급. */
    @PostMapping("/refresh")
    public Mono<ResponseEntity<Map<String, AuthUserResponse>>> refresh(ServerWebExchange exchange) {
        String refreshRaw = cookieValue(exchange, AuthCookies.REFRESH);
        if (refreshRaw == null) {
            return Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED));
        }
        return authService.refresh(refreshRaw, clientIp(exchange))
                .map(session -> sessionResponse(session, false));
    }

    /** 로그아웃 — refresh 폐기 + 쿠키 삭제(멱등 204). */
    @PostMapping("/logout")
    public Mono<ResponseEntity<Void>> logout(ServerWebExchange exchange) {
        String refreshRaw = cookieValue(exchange, AuthCookies.REFRESH);
        Mono<Void> revoke = (refreshRaw == null) ? Mono.empty() : authService.logout(refreshRaw);
        return revoke.then(Mono.fromSupplier(() -> ResponseEntity.noContent()
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header(HttpHeaders.SET_COOKIE, cookies.expire(AuthCookies.ACCESS, AuthCookies.ACCESS_PATH).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.expire(AuthCookies.REFRESH, AuthCookies.REFRESH_PATH).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.expire(AuthCookies.OTP_PENDING, AuthCookies.OTP_PENDING_PATH).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.expire(AuthCookies.CSRF, AuthCookies.CSRF_PATH).toString())
                .<Void>build()));
    }

    // ── 내부 ──────────────────────────────────────────────────────────────

    /** 세션 발급 응답 — access/refresh/csrf 쿠키 + otp_pending 삭제 + {user}. */
    private ResponseEntity<Map<String, AuthUserResponse>> sessionResponse(IssuedSession session, boolean clearPending) {
        var builder = ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header(HttpHeaders.SET_COOKIE, cookies.access(session.accessToken()).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.refresh(session.refreshRaw()).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.csrf(session.csrfToken()).toString());
        if (clearPending) {
            builder.header(HttpHeaders.SET_COOKIE,
                    cookies.expire(AuthCookies.OTP_PENDING, AuthCookies.OTP_PENDING_PATH).toString());
        }
        return builder.body(Map.of("user", AuthUserResponse.from(session.user())));
    }

    /** otp_pending 쿠키 검증 → OtpPending(adminUserId·jti). 무효/만료/타입혼용/소각됨 → 401 OTP_REQUIRED. */
    private TokenService.OtpPending requireOtpPending(ServerWebExchange exchange) {
        String token = cookieValue(exchange, AuthCookies.OTP_PENDING);
        return tokenService.parseOtpPending(token)
                .orElseThrow(() -> new ApiException(ErrorCode.OTP_REQUIRED));
    }

    private static String cookieValue(ServerWebExchange exchange, String name) {
        HttpCookie cookie = exchange.getRequest().getCookies().getFirst(name);
        return cookie == null ? null : cookie.getValue();
    }

    private static String clientIp(ServerWebExchange exchange) {
        var request = exchange.getRequest();
        String xff = request.getHeaders().getFirst("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            int comma = xff.indexOf(',');
            return (comma > 0 ? xff.substring(0, comma) : xff).trim();
        }
        InetSocketAddress remote = request.getRemoteAddress();
        return remote != null ? remote.getAddress().getHostAddress() : "unknown";
    }
}
