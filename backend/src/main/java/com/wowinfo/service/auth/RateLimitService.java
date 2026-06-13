package com.wowinfo.service.auth;

import com.wowinfo.security.AuthProperties;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * IP 단위 rate limit (T6.5, security-spec §5.1 — 앱 메모리, X-9 하이브리드의 메모리 측).
 * <p>
 * login·otp·otp-setup 대상. 고정 1분 윈도우 카운터(단일 인스턴스 전제). 초과 시 {@link Result#allowed()}=false 와
 * 재시도까지 남은 초({@code retryAfterSeconds})를 반환 → 컨트롤러가 429 + {@code Retry-After}. 계정 잠금(영속)
 * 과는 별개 레이어(잠금은 {@code admin_user} 컬럼).
 */
@Service
public class RateLimitService {

    /** 분류별(login/otp) IP 카운터. key = "{bucket}:{ip}". */
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    private final int loginPerMinute;
    private final int otpPerMinute;

    public RateLimitService(AuthProperties props) {
        AuthProperties.Auth.RateLimit rl = props.auth().rateLimit();
        this.loginPerMinute = rl.loginPerMinute();
        this.otpPerMinute = rl.otpPerMinute();
    }

    public Result checkLogin(String ip) {
        return check("login:" + ip, loginPerMinute);
    }

    /** otp 검증·setup 공통 버킷(계정 탈취 시도를 한 IP 한도로 묶는다). */
    public Result checkOtp(String ip) {
        return check("otp:" + ip, otpPerMinute);
    }

    private Result check(String key, int limit) {
        Instant now = Instant.now();
        Window w = windows.compute(key, (k, existing) -> {
            if (existing == null || existing.isExpired(now)) {
                return new Window(now.plus(Duration.ofMinutes(1)), 1);
            }
            return existing.increment();
        });
        if (w.count() <= limit) {
            return new Result(true, 0);
        }
        long retry = Math.max(1, Duration.between(now, w.resetAt()).getSeconds());
        return new Result(false, retry);
    }

    public record Result(boolean allowed, long retryAfterSeconds) {
    }

    /** 불변 윈도우 스냅샷(compute 람다 안에서만 교체). */
    private record Window(Instant resetAt, int count) {
        boolean isExpired(Instant now) {
            return now.isAfter(resetAt);
        }

        Window increment() {
            return new Window(resetAt, count + 1);
        }
    }
}
