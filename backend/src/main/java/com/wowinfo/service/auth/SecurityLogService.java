package com.wowinfo.service.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * 구조화 보안 로깅 (T6.5, security-spec §9.3). 로그인 실패·OTP 실패·잠금·refresh 재사용·403 을 기록한다.
 * <p>
 * <b>민감값 마스킹</b>: 비밀번호 평문·토큰 원문·otp_secret 은 절대 기록하지 않는다. username 은 식별을 위해
 * 부분 마스킹(앞 2자 + {@code ***})한다. 이상 징후 탐지·운영 알림(§9.3)의 1차 소스.
 */
@Service
public class SecurityLogService {

    private static final Logger log = LoggerFactory.getLogger("SECURITY");

    public void loginFailure(String username, String ip, String reason) {
        log.warn("event=LOGIN_FAILURE user={} ip={} reason={}", mask(username), ip, reason);
    }

    public void otpFailure(Long adminUserId, String ip) {
        log.warn("event=OTP_FAILURE adminUserId={} ip={}", adminUserId, ip);
    }

    public void accountLocked(String username, String ip) {
        log.warn("event=ACCOUNT_LOCKED user={} ip={}", mask(username), ip);
    }

    public void refreshReuseDetected(Long adminUserId, String ip) {
        log.error("event=REFRESH_REUSE_DETECTED adminUserId={} ip={} action=REVOKE_ALL", adminUserId, ip);
    }

    public void forbidden(Long adminUserId, String role, String path) {
        log.warn("event=FORBIDDEN adminUserId={} role={} path={}", adminUserId, role, path);
    }

    public void rateLimited(String bucket, String ip) {
        log.warn("event=RATE_LIMITED bucket={} ip={}", bucket, ip);
    }

    /** username 부분 마스킹 — 식별성은 남기되 전체 노출은 피한다. */
    private static String mask(String username) {
        if (username == null || username.isBlank()) {
            return "(none)";
        }
        if (username.length() <= 2) {
            return username.charAt(0) + "***";
        }
        return username.substring(0, 2) + "***";
    }
}
