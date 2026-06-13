package com.wowinfo.security;

import com.wowinfo.service.auth.RateLimitService;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * RateLimitService 단위테스트 (T6.5) — IP 단위 윈도우 카운터, 초과 시 Retry-After.
 */
class RateLimitServiceTest {

    private RateLimitService svc(int loginPerMin) {
        AuthProperties props = new AuthProperties(
                new AuthProperties.Jwt("wowinfo", "", "", Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5)),
                new AuthProperties.Otp("WowInfo", ""),
                new AuthProperties.Auth(5, Duration.ofMinutes(15),
                        new AuthProperties.Auth.RateLimit(loginPerMin, loginPerMin)));
        return new RateLimitService(props);
    }

    @Test
    void underLimit_allowed() {
        RateLimitService svc = svc(3);
        assertThat(svc.checkLogin("1.1.1.1").allowed()).isTrue();
        assertThat(svc.checkLogin("1.1.1.1").allowed()).isTrue();
        assertThat(svc.checkLogin("1.1.1.1").allowed()).isTrue();
    }

    @Test
    void overLimit_blockedWithRetryAfter() {
        RateLimitService svc = svc(2);
        svc.checkLogin("2.2.2.2");
        svc.checkLogin("2.2.2.2");
        RateLimitService.Result third = svc.checkLogin("2.2.2.2");
        assertThat(third.allowed()).isFalse();
        assertThat(third.retryAfterSeconds()).isPositive();
    }

    @Test
    void distinctIps_independentBuckets() {
        RateLimitService svc = svc(1);
        assertThat(svc.checkLogin("3.3.3.3").allowed()).isTrue();
        assertThat(svc.checkLogin("4.4.4.4").allowed()).isTrue();
        assertThat(svc.checkLogin("3.3.3.3").allowed()).isFalse();
    }

    @Test
    void loginAndOtp_separateBuckets() {
        RateLimitService svc = svc(1);
        assertThat(svc.checkLogin("5.5.5.5").allowed()).isTrue();
        assertThat(svc.checkOtp("5.5.5.5").allowed()).isTrue();
    }
}
