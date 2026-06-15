package com.wowinfo.web.dto.media;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * orphan 미디어 GC 리포트 (M14) — {@code POST /api/admin/media/gc} 응답.
 * <p>
 * dryRun=true 면 후보만 산출({@code unreferencedRecords}/{@code orphanFiles} 수 + sample, {@code deleted*}=0).
 * dryRun=false 면 실삭제 후 {@code deleted*}·{@code freedBytes} 를 채운다. 보존기간(M14-D4) 미만이라 제외된
 * 미참조 후보 수는 {@code skippedRecent} 로 보고한다. sample 은 각 최대 {@link MediaGcReport#SAMPLE_LIMIT} 개.
 *
 * @param dryRun             미리보기(true) / 실삭제(false)
 * @param retentionDays      보존기간(일) — N일 미만 미참조분은 제외
 * @param referencedUrlCount 참조집합 url 개수(보존된 media url)
 * @param unreferencedRecords 미참조 media 레코드 후보 수(보존기간 통과분)
 * @param orphanFiles        순수 orphan 디스크 파일 후보 수(보존기간 통과분)
 * @param skippedRecent      보존기간 미만이라 제외한 미참조 후보 수(레코드+파일)
 * @param deletedRecords     실삭제된 media 레코드 수(dryRun 이면 0)
 * @param deletedFiles       실삭제된 디스크 파일 수(레코드 variants + 순수 orphan, dryRun 이면 0)
 * @param freedBytes         실삭제로 회수한 바이트 합(dryRun 이면 0). 레코드는 base {@code size_bytes} 근사
 *                           (variants 추가 파일 제외)·순수 orphan 파일은 실파일 크기.
 * @param sampleRecords      미참조 레코드 표본(최대 50)
 * @param sampleOrphanFiles  순수 orphan 파일 url 표본(최대 50)
 */
public record MediaGcReport(
        boolean dryRun,
        int retentionDays,
        long referencedUrlCount,
        long unreferencedRecords,
        long orphanFiles,
        long skippedRecent,
        long deletedRecords,
        long deletedFiles,
        long freedBytes,
        List<Sample> sampleRecords,
        List<String> sampleOrphanFiles
) {

    /** sample 상한(API 계약). */
    public static final int SAMPLE_LIMIT = 50;

    /**
     * 미참조 레코드 표본 항목.
     *
     * @param id        media id
     * @param url       base url
     * @param filename  표시용 파일명(없으면 null)
     * @param sizeBytes base 바이트
     * @param createdAt 업로드 시각
     */
    public record Sample(
            Long id,
            String url,
            String filename,
            Long sizeBytes,
            OffsetDateTime createdAt
    ) {
    }
}
