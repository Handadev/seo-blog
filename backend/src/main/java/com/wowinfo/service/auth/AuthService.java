package com.wowinfo.service.auth;

import com.wowinfo.domain.AdminRefreshToken;
import com.wowinfo.domain.AdminUser;
import com.wowinfo.repository.AdminRefreshTokenRepository;
import com.wowinfo.repository.AdminUserRepository;
import com.wowinfo.security.AuthProperties;
import com.wowinfo.web.dto.auth.LoginResponse;
import com.wowinfo.web.dto.auth.OtpSetupResponse;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * 인증 플로우 오케스트레이션 (T6.2·T6.3·T6.4, api-spec §3·security-spec §3).
 * <p>
 * login(1차) → otpSetup/otpVerify(2차) → refresh 회전 → logout. 계정 잠금(영속)·리플레이 방지·refresh 회전·
 * 재사용 탐지(계정 전체 폐기)를 담당한다. 발급된 토큰의 쿠키화는 컨트롤러(@code AuthCookies}).
 */
@Service
public class AuthService {

    private final AdminUserRepository users;
    private final AdminRefreshTokenRepository refreshTokens;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokenService;
    private final OtpService otpService;
    private final OtpCrypto otpCrypto;
    private final SecurityLogService securityLog;
    private final AuthProperties.Auth authProps;
    private final java.time.Duration refreshTtl;

    public AuthService(AdminUserRepository users,
                       AdminRefreshTokenRepository refreshTokens,
                       PasswordEncoder passwordEncoder,
                       TokenService tokenService,
                       OtpService otpService,
                       OtpCrypto otpCrypto,
                       SecurityLogService securityLog,
                       AuthProperties props) {
        this.users = users;
        this.refreshTokens = refreshTokens;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
        this.otpService = otpService;
        this.otpCrypto = otpCrypto;
        this.securityLog = securityLog;
        this.authProps = props.auth();
        this.refreshTtl = props.jwt().refreshTtl();
    }

    // ── 1차 로그인 (T6.2) ────────────────────────────────────────────────

    /**
     * 아이디/비번 + is_active 검증 → otp_pending 토큰(raw) 발급. {@link LoginOutcome} 에 응답 body 와 토큰을 함께 담는다.
     * 실패 시 일반화된 {@code UNAUTHENTICATED}(계정 열거 방지). 잠금은 failed_attempts/locked_until 영속.
     */
    public Mono<LoginOutcome> login(String username, String rawPassword, String ip) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        return users.findByUsername(username)
                .flatMap(user -> {
                    if (isLocked(user, now)) {
                        securityLog.loginFailure(username, ip, "LOCKED");
                        return Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED));
                    }
                    // BCrypt 는 CPU 집약·블로킹 — Netty 이벤트루프(R2DBC 연속 스레드) 점유를 막기 위해 boundedElastic 오프로드.
                    return matchesPassword(rawPassword, user.getPasswordHash())
                            .flatMap(matched -> {
                                boolean ok = Boolean.TRUE.equals(user.getIsActive()) && matched;
                                if (!ok) {
                                    return recordFailure(user, username, ip, now)
                                            .then(Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED)));
                                }
                                return resetFailures(user, now)
                                        .map(saved -> {
                                            boolean setupRequired = !Boolean.TRUE.equals(saved.getOtpEnabled());
                                            String pending = tokenService.issueOtpPending(saved, setupRequired);
                                            return new LoginOutcome(new LoginResponse(true, setupRequired), pending);
                                        });
                            });
                })
                // 존재하지 않는 계정도 동일 메시지·동일 형태(타이밍 차이는 무시 수준) — 열거 방지.
                .switchIfEmpty(Mono.defer(() -> {
                    securityLog.loginFailure(username, ip, "NO_SUCH_USER");
                    return Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED));
                }));
    }

    public record LoginOutcome(LoginResponse body, String otpPendingToken) {
    }

    private boolean isLocked(AdminUser user, OffsetDateTime now) {
        return user.getLockedUntil() != null && user.getLockedUntil().isAfter(now);
    }

    private Mono<AdminUser> recordFailure(AdminUser user, String username, String ip, OffsetDateTime now) {
        int attempts = (user.getFailedAttempts() == null ? 0 : user.getFailedAttempts()) + 1;
        user.setFailedAttempts(attempts);
        user.setLastFailedAt(now);
        if (attempts >= authProps.maxFailedAttempts()) {
            user.setLockedUntil(now.plus(authProps.lockDuration()));
            securityLog.accountLocked(username, ip);
        } else {
            securityLog.loginFailure(username, ip, "BAD_CREDENTIALS");
        }
        return users.save(user);
    }

    private Mono<AdminUser> resetFailures(AdminUser user, OffsetDateTime now) {
        if (user.getFailedAttempts() != null && user.getFailedAttempts() != 0
                || user.getLockedUntil() != null) {
            user.setFailedAttempts(0);
            user.setLockedUntil(null);
            return users.save(user);
        }
        return Mono.just(user);
    }

    // ── OTP 등록 (T6.3) ──────────────────────────────────────────────────

    /**
     * OTP 등록 시작 — secret 생성(암호화 임시 보관, otp_enabled=false 유지) + provisioning URI 반환.
     * 이미 등록 완료된 계정이면 409 CONFLICT. 확정은 첫 {@link #otpVerify} 성공 시.
     */
    public Mono<OtpSetupResponse> otpSetup(Long adminUserId) {
        return users.findById(adminUserId)
                .switchIfEmpty(Mono.error(new ApiException(ErrorCode.OTP_REQUIRED)))
                .flatMap(user -> {
                    if (Boolean.TRUE.equals(user.getOtpEnabled())) {
                        return Mono.error(new ApiException(ErrorCode.CONFLICT, "이미 OTP가 등록된 계정입니다."));
                    }
                    String secret = otpService.generateSecret();
                    user.setOtpSecret(otpCrypto.encrypt(secret));
                    // 재등록 — 새 secret 기준으로 리플레이 기록 초기화(이전 secret 의 스텝 이력 무의미).
                    otpService.resetReplay(adminUserId);
                    return users.save(user)
                            .thenReturn(new OtpSetupResponse(secret,
                                    otpService.provisioningUri(user.getUsername(), secret)));
                });
    }

    // ── OTP 검증 + JWT 발급 (T6.3) ──────────────────────────────────────

    /**
     * TOTP 코드 검증 → Access/Refresh 발급 + refresh 해시 저장 + last_login_at 갱신. 미등록 계정은 첫 성공 시
     * otp_enabled=true 확정. secret 미설정(setup 미수행) 또는 코드 불일치 → OTP_INVALID.
     * <p>
     * <b>무차별 대입 바운드</b>: OTP 실패도 password 실패와 동일하게 per-account 잠금 카운터에 반영한다(IP rate
     * limit 만으로는 otp_pending(5분) 재사용 추측을 충분히 막지 못함). 잠긴 계정은 OTP_INVALID(사유 비구분).
     * 성공 시 otp_pending jti 를 소각해 같은 토큰 재사용을 차단한다(1회성).
     */
    public Mono<IssuedSession> otpVerify(TokenService.OtpPending pending, String code, String ip) {
        Long adminUserId = pending.adminUserId();
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        return users.findById(adminUserId)
                .switchIfEmpty(Mono.error(new ApiException(ErrorCode.OTP_REQUIRED)))
                .flatMap(user -> {
                    if (isLocked(user, now)) {
                        securityLog.otpFailure(adminUserId, ip);
                        return Mono.error(new ApiException(ErrorCode.OTP_INVALID));
                    }
                    String encrypted = user.getOtpSecret();
                    if (encrypted == null || encrypted.isBlank()) {
                        // setup 을 거치지 않았다 — 등록 플로우 필요.
                        return Mono.error(new ApiException(ErrorCode.OTP_REQUIRED));
                    }
                    String secret = otpCrypto.decrypt(encrypted);
                    if (!otpService.verify(adminUserId, secret, code)) {
                        securityLog.otpFailure(adminUserId, ip);
                        // OTP 실패도 per-account 잠금에 반영 — 무차별 추측 바운드.
                        return recordFailure(user, user.getUsername(), ip, now)
                                .then(Mono.error(new ApiException(ErrorCode.OTP_INVALID)));
                    }
                    user.setOtpEnabled(true);
                    user.setLastLoginAt(now);
                    user.setFailedAttempts(0);
                    user.setLockedUntil(null);
                    // 성공 — otp_pending 토큰 1회성 소각(재사용 차단).
                    tokenService.burnOtpPending(pending.jti());
                    return users.save(user).flatMap(saved -> issueSession(saved, now));
                });
    }

    /** Access + Refresh(회전 신규) + CSRF 발급. refresh 는 해시만 DB 저장. */
    private Mono<IssuedSession> issueSession(AdminUser user, OffsetDateTime now) {
        String access = tokenService.issueAccess(user);
        String refreshRaw = tokenService.issueRefresh(user);
        String jti = tokenService.parseRefresh(refreshRaw).orElseThrow().jti();
        AdminRefreshToken row = AdminRefreshToken.builder()
                .adminUserId(user.getId())
                .tokenHash(TokenHashing.sha256Hex(jti))
                .issuedAt(now)
                .expiresAt(now.plus(refreshTtl))
                .build();
        return refreshTokens.save(row)
                .thenReturn(new IssuedSession(user, access, refreshRaw, TokenHashing.randomCsrf()));
    }

    // ── refresh 회전 + 재사용 탐지 (T6.4) ───────────────────────────────

    /**
     * refresh 검증·회전. 유효 → 기존 행 revoke + replaced_by + 신규 INSERT + 새 Access/Refresh.
     * 이미 revoke 된 토큰 재사용 → 탈취 의심 → 계정 전체 refresh 폐기 + 409 CONFLICT.
     * 미존재/만료 → 401 UNAUTHENTICATED.
     */
    public Mono<IssuedSession> refresh(String refreshRaw, String ip) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        var parsed = tokenService.parseRefresh(refreshRaw);
        if (parsed.isEmpty()) {
            return Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED));
        }
        String jti = parsed.get().jti();
        String hash = TokenHashing.sha256Hex(jti);
        return refreshTokens.findByTokenHash(hash)
                .switchIfEmpty(Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED)))
                .flatMap(row -> {
                    if (row.getRevokedAt() != null) {
                        // 이미 회전된 토큰 재사용 → 탈취 정황 → 계정 전체 폐기.
                        securityLog.refreshReuseDetected(row.getAdminUserId(), ip);
                        return revokeAllForUser(row.getAdminUserId(), now)
                                .then(Mono.error(new ApiException(ErrorCode.CONFLICT,
                                        "토큰 재사용이 감지되어 전체 세션을 폐기했습니다.")));
                    }
                    return users.findById(row.getAdminUserId())
                            .switchIfEmpty(Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED)))
                            .flatMap(user -> rotate(user, row, now));
                });
    }

    private Mono<IssuedSession> rotate(AdminUser user, AdminRefreshToken old, OffsetDateTime now) {
        String access = tokenService.issueAccess(user);
        String newRefreshRaw = tokenService.issueRefresh(user);
        String newJti = tokenService.parseRefresh(newRefreshRaw).orElseThrow().jti();
        AdminRefreshToken fresh = AdminRefreshToken.builder()
                .adminUserId(user.getId())
                .tokenHash(TokenHashing.sha256Hex(newJti))
                .issuedAt(now)
                .expiresAt(now.plus(refreshTtl))
                .build();
        return refreshTokens.save(fresh)
                .flatMap(saved -> {
                    old.setRevokedAt(now);
                    old.setReplacedBy(saved.getId());
                    return refreshTokens.save(old);
                })
                .thenReturn(new IssuedSession(user, access, newRefreshRaw, TokenHashing.randomCsrf()));
    }

    private Mono<Void> revokeAllForUser(Long adminUserId, OffsetDateTime now) {
        return refreshTokens.findByAdminUserId(adminUserId)
                .filter(t -> t.getRevokedAt() == null)
                .flatMap(t -> {
                    t.setRevokedAt(now);
                    return refreshTokens.save(t);
                })
                .then();
    }

    // ── 로그아웃 (T6.4) ──────────────────────────────────────────────────

    /** 현재 refresh 폐기(멱등) — 토큰이 없거나 이미 폐기여도 정상 완료. */
    public Mono<Void> logout(String refreshRaw) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        var parsed = tokenService.parseRefresh(refreshRaw);
        if (parsed.isEmpty()) {
            return Mono.empty();
        }
        String hash = TokenHashing.sha256Hex(parsed.get().jti());
        return refreshTokens.findByTokenHash(hash)
                .flatMap(row -> {
                    if (row.getRevokedAt() == null) {
                        row.setRevokedAt(now);
                        return refreshTokens.save(row).then();
                    }
                    return Mono.empty();
                })
                .then();
    }

    // ── 비밀번호 변경 후 재발급 지원 (T6.7 에서 호출) ──────────────────

    /** 계정 전체 refresh 폐기 후 새 세션 발급 — 비밀번호 변경 시 다른 세션 강제 로그아웃 + 현재 세션 갱신. */
    public Mono<IssuedSession> revokeAllAndReissue(AdminUser user) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        return revokeAllForUser(user.getId(), now).then(issueSession(user, now));
    }

    /** BCrypt 비교를 boundedElastic 으로 오프로드 — 이벤트루프 블로킹 회피. hash 가 null 이면 false. */
    private Mono<Boolean> matchesPassword(String raw, String hash) {
        if (hash == null) {
            return Mono.just(false);
        }
        return Mono.fromCallable(() -> passwordEncoder.matches(raw, hash))
                .subscribeOn(Schedulers.boundedElastic());
    }
}
