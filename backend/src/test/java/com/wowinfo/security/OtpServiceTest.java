package com.wowinfo.security;

import com.wowinfo.service.auth.OtpCrypto;
import com.wowinfo.service.auth.OtpService;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.code.HashingAlgorithm;
import dev.samstevens.totp.time.SystemTimeProvider;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * OtpService·OtpCrypto 단위테스트 (T6.3) — TOTP 검증·리플레이 방지·AES-GCM 왕복.
 */
class OtpServiceTest {

    private final DefaultCodeGenerator gen = new DefaultCodeGenerator(HashingAlgorithm.SHA1, 6);
    private final SystemTimeProvider time = new SystemTimeProvider();

    private AuthProperties props() {
        return new AuthProperties(
                new AuthProperties.Jwt("wowinfo", "", "", Duration.ofMinutes(30), Duration.ofDays(14), Duration.ofMinutes(5)),
                new AuthProperties.Otp("WowInfo", ""),
                new AuthProperties.Auth(5, Duration.ofMinutes(15),
                        new AuthProperties.Auth.RateLimit(10, 10)));
    }

    /** 키 미설정 임시키 기동을 허용하는 비운영 프로파일 환경(H3 fail-fast 우회). */
    private static MockEnvironment testEnv() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("test");
        return env;
    }

    private String currentCode(String secret) throws Exception {
        long step = Math.floorDiv(time.getTime(), 30);
        return gen.generate(secret, step);
    }

    @Test
    void verify_validCode_succeeds() throws Exception {
        OtpService svc = new OtpService(props());
        String secret = svc.generateSecret();
        assertThat(svc.verify(1L, secret, currentCode(secret))).isTrue();
    }

    @Test
    void verify_wrongCode_fails() {
        OtpService svc = new OtpService(props());
        String secret = svc.generateSecret();
        assertThat(svc.verify(1L, secret, "000000")).isFalse();
    }

    @Test
    void verify_replaySameStep_isRejected() throws Exception {
        OtpService svc = new OtpService(props());
        String secret = svc.generateSecret();
        String code = currentCode(secret);
        assertThat(svc.verify(1L, secret, code)).isTrue();
        // 동일 스텝 코드 재사용 → 거부(리플레이 방지).
        assertThat(svc.verify(1L, secret, code)).isFalse();
    }

    @Test
    void provisioningUri_hasExpectedShape() {
        OtpService svc = new OtpService(props());
        String uri = svc.provisioningUri("admin", "JBSWY3DPEHPK3PXP");
        assertThat(uri).startsWith("otpauth://totp/WowInfo:admin")
                .contains("secret=JBSWY3DPEHPK3PXP")
                .contains("issuer=WowInfo")
                .contains("digits=6")
                .contains("period=30");
    }

    @Test
    void crypto_roundTrip() {
        OtpCrypto crypto = new OtpCrypto(props(), testEnv());
        String secret = "JBSWY3DPEHPK3PXP";
        String enc = crypto.encrypt(secret);
        assertThat(enc).isNotEqualTo(secret);
        assertThat(crypto.decrypt(enc)).isEqualTo(secret);
    }

    @Test
    void crypto_differentCiphertextEachTime_dueToRandomIv() {
        OtpCrypto crypto = new OtpCrypto(props(), testEnv());
        String secret = "JBSWY3DPEHPK3PXP";
        assertThat(crypto.encrypt(secret)).isNotEqualTo(crypto.encrypt(secret));
    }

    // ── H3: 키 미설정 fail-fast ──

    @Test
    void crypto_blankKey_prodProfile_failsFast() {
        // prod 등 비-local/test 프로파일 + enc-key 미설정 → 임시 키 기동 금지(2FA 락아웃 사고 차단).
        MockEnvironment prod = new MockEnvironment();
        prod.setActiveProfiles("prod");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> new OtpCrypto(props(), prod))
                .isInstanceOf(IllegalStateException.class);
    }

    // ── team-fix #2: 리플레이 가드 원자성(check-then-put 레이스 제거) ──

    @Test
    void verify_concurrentSameStepCode_exactlyOneSucceeds() throws Exception {
        OtpService svc = new OtpService(props());
        String secret = svc.generateSecret();
        String code = currentCode(secret);

        int threads = 32;
        var pool = java.util.concurrent.Executors.newFixedThreadPool(threads);
        try {
            var ready = new java.util.concurrent.CountDownLatch(threads);
            var go = new java.util.concurrent.CountDownLatch(1);
            var successes = new java.util.concurrent.atomic.AtomicInteger();
            var futures = new java.util.ArrayList<java.util.concurrent.Future<?>>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    try {
                        go.await();   // 모든 스레드를 동시에 출발시켜 레이스를 최대화.
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                        return;
                    }
                    if (svc.verify(7L, secret, code)) {
                        successes.incrementAndGet();
                    }
                }));
            }
            ready.await();
            go.countDown();
            for (var f : futures) {
                f.get();
            }
            // 같은 (계정, 스텝, 코드)에 동시 요청해도 정확히 하나만 통과해야 한다(나머지는 리플레이로 거부).
            assertThat(successes.get()).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }
}
