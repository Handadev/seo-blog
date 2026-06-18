package com.wowinfo.security;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.service.auth.TokenService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.time.Duration;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * TokenService 단위테스트 (T6.1) — Spring 컨텍스트 없이 키 자동생성으로 서명·검증·typ 혼용 거부를 검증한다.
 * <p>
 * 비대칭 RS256: 같은 JVM 의 ephemeral 키쌍으로 sign/verify. typ 클레임 불일치(access↔refresh)는 parse 가
 * empty 를 반환해야 한다(security-spec §3.3).
 */
class TokenServiceTest {

    private TokenService newService(Duration accessTtl, Duration refreshTtl, Duration otpTtl) {
        AuthProperties props = new AuthProperties(
                new AuthProperties.Jwt("wowinfo", "", "", accessTtl, refreshTtl, otpTtl),
                new AuthProperties.Otp("WowInfo", ""),
                new AuthProperties.Auth(5, Duration.ofMinutes(15),
                        new AuthProperties.Auth.RateLimit(10, 10)));
        return new TokenService(new JwtKeyProvider(props, testEnv()), props);
    }

    /** 키 미설정 임시키 기동을 허용하는 비운영 프로파일 환경(H3 fail-fast 우회). */
    private static MockEnvironment testEnv() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("test");
        return env;
    }

    private AdminUser user() {
        return AdminUser.builder().id(7L).username("admin").role(AdminRole.SUPER_ADMIN).build();
    }

    @Test
    void access_roundTrip_carriesPrincipal() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        String token = svc.issueAccess(user());

        Optional<AuthPrincipal> principal = svc.parseAccess(token);
        assertThat(principal).isPresent();
        assertThat(principal.get().adminUserId()).isEqualTo(7L);
        assertThat(principal.get().username()).isEqualTo("admin");
        assertThat(principal.get().role()).isEqualTo(AdminRole.SUPER_ADMIN);
    }

    @Test
    void refresh_roundTrip_carriesJti() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        String token = svc.issueRefresh(user());

        var parsed = svc.parseRefresh(token);
        assertThat(parsed).isPresent();
        assertThat(parsed.get().adminUserId()).isEqualTo(7L);
        assertThat(parsed.get().jti()).isNotBlank();
    }

    @Test
    void typConfusion_accessParsedAsRefresh_returnsEmpty() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        String access = svc.issueAccess(user());
        assertThat(svc.parseRefresh(access)).isEmpty();
        assertThat(svc.parseOtpPending(access)).isEmpty();
    }

    @Test
    void typConfusion_refreshParsedAsAccess_returnsEmpty() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        String refresh = svc.issueRefresh(user());
        assertThat(svc.parseAccess(refresh)).isEmpty();
    }

    @Test
    void otpPending_carriesSetupRequiredFlag() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        String pending = svc.issueOtpPending(user(), true);
        var parsed = svc.parseOtpPending(pending);
        assertThat(parsed).isPresent();
        assertThat(parsed.get().adminUserId()).isEqualTo(7L);
        assertThat(parsed.get().setupRequired()).isTrue();
    }

    @Test
    void expiredToken_returnsEmpty() {
        TokenService svc = newService(Duration.ofSeconds(-1), Duration.ofDays(14), Duration.ofMinutes(5));
        String access = svc.issueAccess(user());
        assertThat(svc.parseAccess(access)).isEmpty();
    }

    @Test
    void tamperedSignature_returnsEmpty() {
        // 한 키쌍으로 서명한 토큰을 다른 키쌍 서비스가 검증 → 서명 불일치 → empty.
        TokenService signer = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        TokenService other = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        String token = signer.issueAccess(user());
        assertThat(other.parseAccess(token)).isEmpty();
    }

    @Test
    void garbageToken_returnsEmpty() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        assertThat(svc.parseAccess("not.a.jwt")).isEmpty();
        assertThat(svc.parseAccess("")).isEmpty();
        assertThat(svc.parseAccess(null)).isEmpty();
    }

    // ── H3: 키 미설정 fail-fast ──

    @Test
    void jwtKeyProvider_blankKeys_prodProfile_failsFast() {
        // prod 등 비-local/test 프로파일 + 키 미설정 → 임시 키 기동 금지(토큰 위조 신뢰기반 보호).
        AuthProperties blank = new AuthProperties(
                new AuthProperties.Jwt("wowinfo", "", "", Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5)),
                new AuthProperties.Otp("WowInfo", ""),
                new AuthProperties.Auth(5, Duration.ofMinutes(15),
                        new AuthProperties.Auth.RateLimit(10, 10)));
        MockEnvironment prod = new MockEnvironment();
        prod.setActiveProfiles("prod");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> new JwtKeyProvider(blank, prod))
                .isInstanceOf(IllegalStateException.class);
    }

    // ── team-fix #4: issuer 검증 ────────────────────────────────────────

    @Test
    void issuerMismatch_returnsEmpty() {
        // 같은 키쌍을 공유하되 issuer 가 다른 두 서비스 — 서명은 통과해도 iss 불일치로 거부.
        AuthProperties propsA = propsWithIssuer("issuer-a");
        JwtKeyProvider sharedKeys = new JwtKeyProvider(propsA, testEnv());
        TokenService signerA = new TokenService(sharedKeys, propsA);
        TokenService verifierB = new TokenService(sharedKeys, propsWithIssuer("issuer-b"));

        String token = signerA.issueAccess(user());
        assertThat(signerA.parseAccess(token)).isPresent();   // 같은 issuer → 통과
        assertThat(verifierB.parseAccess(token)).isEmpty();    // 다른 issuer → 거부(서명은 유효)
    }

    // ── team-fix #1: otp_pending 1회성 소각(burn) ──────────────────────

    @Test
    void otpPending_burned_thenRejected() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        String pending = svc.issueOtpPending(user(), false);

        var first = svc.parseOtpPending(pending);
        assertThat(first).isPresent();
        svc.burnOtpPending(first.get().jti());

        // 소각 후 동일 토큰 재파싱 → empty(재사용 차단).
        assertThat(svc.parseOtpPending(pending)).isEmpty();
    }

    @Test
    void otpPending_carriesJti() {
        TokenService svc = newService(Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5));
        var parsed = svc.parseOtpPending(svc.issueOtpPending(user(), true));
        assertThat(parsed).isPresent();
        assertThat(parsed.get().jti()).isNotBlank();
    }

    private AuthProperties propsWithIssuer(String issuer) {
        return new AuthProperties(
                new AuthProperties.Jwt(issuer, "", "", Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5)),
                new AuthProperties.Otp("WowInfo", ""),
                new AuthProperties.Auth(5, Duration.ofMinutes(15),
                        new AuthProperties.Auth.RateLimit(10, 10)));
    }
}
