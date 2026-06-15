package com.wowinfo.web;

import com.wowinfo.service.admin.MediaGcService;
import com.wowinfo.web.dto.media.MediaGcReport;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * orphan 미디어 GC API (M14, 결정 M14-D3) — ⚠️ 파괴적. <b>SUPER_ADMIN 전용</b>(SecurityConfig 권위 강제).
 * <p>
 * {@code POST /api/admin/media/gc?dryRun=true|false} — dryRun 기본 true(미리보기·후보만). false 면 미참조 media
 * 레코드 + 순수 orphan 디스크 파일을 실삭제하고 회수 바이트까지 보고한다. 보존기간(N일 미만 미참조분 제외)은
 * {@code app.media.gc.retention-days}(기본 7). 응답은 no-store.
 */
@RestController
@RequestMapping("/api/admin/media/gc")
public class AdminMediaGcController {

    private final MediaGcService mediaGcService;
    private final int retentionDays;

    public AdminMediaGcController(MediaGcService mediaGcService,
                                  @Value("${app.media.gc.retention-days:7}") int retentionDays) {
        this.mediaGcService = mediaGcService;
        this.retentionDays = retentionDays;
    }

    /** GC 실행 — dryRun 기본 true. 200 + 리포트, no-store. */
    @PostMapping
    public Mono<ResponseEntity<MediaGcReport>> gc(@RequestParam(defaultValue = "true") boolean dryRun) {
        return mediaGcService.runGc(dryRun, retentionDays)
                .map(report -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(report));
    }
}
