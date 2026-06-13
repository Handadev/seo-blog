package com.wowinfo.service.auth;

import com.wowinfo.repository.AdminRefreshTokenRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * 만료·폐기 refresh 토큰 주기 정리 (T6.4, security-spec §3.3·data-model §4.7).
 * <p>
 * 폐기(revoked_at) 행은 재사용 탐지의 근거이지만 영구 보존이 불필요하므로 만료분과 함께 정리한다(재사용 탐지
 * 윈도우는 토큰 수명 내). 단일 인스턴스 전제(@Scheduled). 운영에서 cron 은 env 로 조정 가능.
 */
@Component
public class RefreshTokenCleanup {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenCleanup.class);

    private final AdminRefreshTokenRepository refreshTokens;

    public RefreshTokenCleanup(AdminRefreshTokenRepository refreshTokens) {
        this.refreshTokens = refreshTokens;
    }

    /** 매시 정각 정리. cutoff=현재(UTC) — expires_at 이 지났거나 revoked 인 행 삭제. */
    @Scheduled(cron = "${app.auth.refresh-cleanup-cron:0 0 * * * *}")
    public void purge() {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        refreshTokens.deleteExpiredOrRevoked(now)
                .doOnNext(n -> {
                    if (n != null && n > 0) {
                        log.info("refresh 토큰 정리: {}건 삭제", n);
                    }
                })
                .subscribe(null, e -> log.warn("refresh 토큰 정리 실패", e));
    }
}
