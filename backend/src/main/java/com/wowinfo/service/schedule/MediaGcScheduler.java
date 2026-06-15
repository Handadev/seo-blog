package com.wowinfo.service.schedule;

import com.wowinfo.service.admin.MediaGcService;
import com.wowinfo.web.dto.media.MediaGcReport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * orphan 미디어 GC 스케줄러 (M14, 결정 M14-D3) — opt-in. 단일 인스턴스 전제(@Scheduled).
 * <p>
 * {@code app.media.gc.scheduler.enabled=true}(기본 false) 일 때만 빈이 생성된다. cron 은
 * {@code app.media.gc.scheduler.cron}(기본 "0 0 4 * * *"). dry-run 은 {@code app.media.gc.scheduler.dry-run}
 * (기본 true=enabled 여도 로그만, 운영자가 false 로 실삭제 전환). 보존기간은 공통 키 {@code app.media.gc.retention-days}.
 * <p>
 * reactive 규율: 스케줄러 스레드에서만 {@code block()} 으로 완료를 대기한다(파이프라인 자체는 non-blocking,
 * 디스크 IO 는 StorageService 가 boundedElastic 으로 오프로딩). 실패는 다음 주기로 격리(로그만).
 */
@Component
@ConditionalOnProperty(prefix = "app.media.gc.scheduler", name = "enabled", havingValue = "true")
public class MediaGcScheduler {

    private static final Logger log = LoggerFactory.getLogger(MediaGcScheduler.class);

    private final MediaGcService mediaGcService;
    private final boolean dryRun;
    private final int retentionDays;

    public MediaGcScheduler(MediaGcService mediaGcService,
                            @Value("${app.media.gc.scheduler.dry-run:true}") boolean dryRun,
                            @Value("${app.media.gc.retention-days:7}") int retentionDays) {
        this.mediaGcService = mediaGcService;
        this.dryRun = dryRun;
        this.retentionDays = retentionDays;
    }

    /** cron 주기 GC. dry-run 기본 true(로그만). 실패는 로그만 남기고 다음 주기 재시도. */
    @Scheduled(cron = "${app.media.gc.scheduler.cron:0 0 4 * * *}")
    public void run() {
        try {
            MediaGcReport report = mediaGcService.runGc(dryRun, retentionDays).block();
            if (report != null) {
                log.info("미디어 GC 스케줄 완료(dryRun={}): 미참조 레코드 {}·orphan 파일 {}·삭제 레코드 {}·삭제 파일 {}",
                        report.dryRun(), report.unreferencedRecords(), report.orphanFiles(),
                        report.deletedRecords(), report.deletedFiles());
            }
        } catch (RuntimeException ex) {
            log.warn("미디어 GC 스케줄 실패 — 다음 주기 재시도", ex);
        }
    }
}
