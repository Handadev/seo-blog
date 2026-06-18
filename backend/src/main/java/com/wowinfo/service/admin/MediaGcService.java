package com.wowinfo.service.admin;

import com.wowinfo.domain.Media;
import com.wowinfo.repository.MediaRepository;
import com.wowinfo.service.upload.StorageService;
import com.wowinfo.web.dto.media.MediaGcReport;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * orphan 미디어 GC 핵심 서비스 (M14, 결정 M14-D1~D5) — ⚠️ 파괴적, 안전 최우선.
 * <p>
 * <b>D1 참조집합(최대 포괄)</b>: {@link MediaRepository#findReferenceTexts()} 가 글 {@code body·cover_image·og_image}
 * + {@code site_setting} 값 전부(JSONB 텍스트)를 방출한다. 이 텍스트들에 media url(base 또는 variant 중 하나라도)이
 * 부분문자열로 나오면 "사용 중"으로 보존한다(누락=오삭제라 포괄적으로).
 * <p>
 * <b>D2 정리 2종</b>: ① 어디에도 참조 안 된 {@code media} 레코드 → 레코드 + variants 파일 전부 삭제. ② 레코드도 없고
 * 참조도 없는 순수 orphan 디스크 파일(/uploads walk) → 파일 삭제.
 * <p>
 * <b>D4 보존기간</b>: {@code app.media.gc.retention-days}(기본 7). {@code media.created_at}(레코드)·파일 mtime(orphan)이
 * N일 미만이면 제외(작성 중 글·방금 올린 라이브러리 이미지 보호) → {@code skippedRecent} 로 집계.
 * <p>
 * <b>D5 안전</b>: dryRun 기본·삭제 로그(개수·경로)·트래버설 차단({@link StorageService} 재사용)·멀티 인스턴스 독립.
 * 블로킹 없는 reactive 파이프라인이며 디스크 IO 는 StorageService 가 boundedElastic 으로 오프로딩한다.
 */
@Service
public class MediaGcService {

    private static final Logger log = LoggerFactory.getLogger(MediaGcService.class);

    /**
     * 동시 실행 가드 (Fix2) — 실삭제(dryRun=false) 경로가 인터리브돼 같은 파일을 중복 삭제하는 것을 방지.
     * compareAndSet(false→true) 가 실패하면 이미 실행 중 → 409 반환(API) / skip+로그(스케줄러).
     * dryRun=true 는 읽기 전용이라 가드 대상이 아니다.
     */
    private final AtomicBoolean running = new AtomicBoolean(false);

    private final MediaRepository mediaRepository;
    private final StorageService storageService;

    public MediaGcService(MediaRepository mediaRepository, StorageService storageService) {
        this.mediaRepository = mediaRepository;
        this.storageService = storageService;
    }

    /**
     * GC 실행. dryRun=true 면 후보 산출·리포트만(가드 없이 조회), false 면 미참조 레코드 + 순수 orphan 파일을
     * 실삭제한다(동시 실행 방지 가드 적용 — 이미 실행 중이면 409 CONFLICT).
     *
     * @param dryRun        미리보기(true) / 실삭제(false)
     * @param retentionDays 보존기간(일) — N일 미만 미참조분 제외
     */
    public Mono<MediaGcReport> runGc(boolean dryRun, int retentionDays) {
        int safeDays = Math.max(retentionDays, 0);
        Instant cutoff = OffsetDateTime.now(ZoneOffset.UTC).minusDays(safeDays).toInstant();

        // 실삭제 경로: 동시 실행 가드(Fix2). dryRun 은 읽기 전용이라 가드 불필요.
        if (!dryRun && !running.compareAndSet(false, true)) {
            return Mono.error(new ApiException(ErrorCode.CONFLICT, "미디어 정리가 이미 실행 중입니다."));
        }

        // 참조 매칭(D1) — 전 콘텐츠를 하나의 거대 String 으로 합치지 않고 스트리밍한다(성능: peak 메모리 =
        // 참조 텍스트 1건 + 후보 url 집합). 후보 url(전 media url ∪ 전 디스크 파일 url)을 먼저 모은 뒤,
        // findReferenceTexts() 를 한 건씩 흘려보며 그 안에 부분문자열로 등장하는 후보 url 을 referenced 에
        // 축적한다. 두 소비자(레코드/디스크 orphan)는 referenced.contains 로 동일 의미를 유지한다
        // (url 에 개행이 없으므로 "어떤 텍스트가 url 을 포함" ≡ 기존 blob.contains(url), 누락=오삭제 불변식 보존).
        Mono<List<Media>> allMediaMono = mediaRepository.findAll().collectList();
        Mono<List<StorageService.StoredFile>> allFilesMono = storageService.listAll().collectList();

        Mono<MediaGcReport> pipeline = Mono.zip(allMediaMono, allFilesMono).flatMap(tuple -> {
            List<Media> all = tuple.getT1();
            List<StorageService.StoredFile> files = tuple.getT2();

            Set<String> candidateUrls = new LinkedHashSet<>();
            for (Media m : all) {
                candidateUrls.addAll(urlsOf(m));
            }
            for (StorageService.StoredFile f : files) {
                candidateUrls.add(f.url());
            }

            return mediaRepository.findReferenceTexts()
                    .reduce(new LinkedHashSet<String>(), (referenced, text) -> {
                        if (text != null && !text.isEmpty()) {
                            for (String u : candidateUrls) {
                                if (!referenced.contains(u) && text.contains(u)) {
                                    referenced.add(u);
                                }
                            }
                        }
                        return referenced;
                    })
                    .map(referenced -> {
                        log.debug("미디어 GC 스캔: media {}건·디스크 {}건·참조 url {}/{}개 (dryRun={}, retention={}일)",
                                all.size(), files.size(), referenced.size(), candidateUrls.size(), dryRun, safeDays);

                        // 참조된 media url 집합(보존). base 또는 variant 중 하나라도 참조되면 전부 보존.
                        Set<String> referencedMediaUrls = new LinkedHashSet<>();
                        List<Media> unreferenced = new ArrayList<>();
                        long skippedRecent = 0;
                        for (Media m : all) {
                            Set<String> urls = urlsOf(m);
                            boolean refd = urls.stream().anyMatch(referenced::contains);
                            if (refd) {
                                referencedMediaUrls.addAll(urls);
                            } else if (m.isBookmarked()) {
                                // 북마크된 레코드는 미참조여도 삭제 후보에서 제외(사이트 공용 즐겨찾기, M17-D2).
                                // url 도 보존집합에 넣어 디스크 orphan 스캔이 같은 파일을 지우지 않게 한다.
                                referencedMediaUrls.addAll(urls);
                            } else if (isRecent(m.getCreatedAt(), cutoff)) {
                                skippedRecent++; // 미참조지만 보존기간 미만 → 제외(작성 중 보호, D4).
                            } else {
                                unreferenced.add(m);
                            }
                        }
                        OrphanResult orphan = classifyOrphanFiles(files, referenced, referencedMediaUrls, all, cutoff);
                        log.debug("미디어 GC 디스크 스캔: orphan 파일 {}건·보존기간 제외 {}건",
                                orphan.files.size(), orphan.skippedRecent);
                        return new ScanResult(referencedMediaUrls.size(), unreferenced, orphan.files,
                                skippedRecent + orphan.skippedRecent);
                    })
                    .flatMap(scan -> finish(dryRun, safeDays, scan.referencedUrlCount(),
                            scan.unreferenced(), scan.orphanFiles(), scan.skippedRecent()));
        });

        // 실삭제 경로: 완료(성공/실패) 시 반드시 가드 해제(finally).
        if (!dryRun) {
            pipeline = pipeline.doFinally(sig -> running.set(false));
        }
        return pipeline;
    }

    /**
     * 순수 orphan 파일 산출 — /uploads walk 결과 중 (a) 어떤 media url 에도 속하지 않고 (b) 참조집합에도 없고
     * (c) mtime 이 보존기간을 통과한 파일. media 가 관리하는 url(보존·미참조 레코드 variants 포함)은 모두 제외해
     * 레코드 삭제 경로와 중복 삭제하지 않는다.
     */
    private OrphanResult classifyOrphanFiles(List<StorageService.StoredFile> files, Set<String> referenced,
                                             Set<String> referencedMediaUrls, List<Media> all, Instant cutoff) {
        Set<String> allMediaUrls = new LinkedHashSet<>();
        for (Media m : all) {
            allMediaUrls.addAll(urlsOf(m));
        }
        OrphanResult acc = new OrphanResult();
        for (StorageService.StoredFile f : files) {
            if (allMediaUrls.contains(f.url()) || referencedMediaUrls.contains(f.url())) {
                continue; // media 가 관리하는 파일 — 레코드 경로가 담당.
            }
            if (referenced.contains(f.url())) {
                continue; // 레코드 없지만 참조 중(스트레이 본문 참조) — 보존. referenced ≡ 기존 refText.contains.
            }
            if (isRecent(f.modifiedAt(), cutoff)) {
                acc.skippedRecent++; // 보존기간 미만 orphan 파일 제외(D4).
                continue;
            }
            acc.files.add(f);
        }
        return acc;
    }

    /** 스캔 결과 묶음 — 레코드/파일 분류 산출물(finish 로 전달). */
    private record ScanResult(long referencedUrlCount, List<Media> unreferenced,
                              List<StorageService.StoredFile> orphanFiles, long skippedRecent) {
    }

    /** dryRun 이면 리포트만, 아니면 삭제 수행 후 deleted*·freedBytes 를 채운 리포트. */
    private Mono<MediaGcReport> finish(boolean dryRun, int retentionDays, long referencedUrlCount,
                                       List<Media> unreferenced, List<StorageService.StoredFile> orphanFiles,
                                       long skippedRecent) {
        List<MediaGcReport.Sample> sampleRecords = unreferenced.stream()
                .limit(MediaGcReport.SAMPLE_LIMIT)
                .map(m -> new MediaGcReport.Sample(m.getId(), m.getUrl(), m.getOriginalFilename(),
                        m.getSizeBytes(), m.getCreatedAt()))
                .toList();
        List<String> sampleOrphans = orphanFiles.stream()
                .limit(MediaGcReport.SAMPLE_LIMIT)
                .map(StorageService.StoredFile::url)
                .toList();

        if (dryRun) {
            log.info("미디어 GC(dry-run): 미참조 레코드 {}건·orphan 파일 {}건·보존기간 제외 {}건 (참조 url {}개)",
                    unreferenced.size(), orphanFiles.size(), skippedRecent, referencedUrlCount);
            return Mono.just(new MediaGcReport(true, retentionDays, referencedUrlCount,
                    unreferenced.size(), orphanFiles.size(), skippedRecent,
                    0, 0, 0, sampleRecords, sampleOrphans));
        }

        return deleteRecords(unreferenced)
                .zipWith(deleteOrphanFiles(orphanFiles))
                .map(t -> {
                    DeleteStat recStat = t.getT1();
                    DeleteStat fileStat = t.getT2();
                    long deletedFiles = recStat.files + fileStat.files;
                    long freed = recStat.bytes + fileStat.bytes;
                    log.warn("미디어 GC(실삭제): 레코드 {}건·파일 {}건 삭제·{} bytes 회수·보존기간 제외 {}건",
                            recStat.records, deletedFiles, freed, skippedRecent);
                    return new MediaGcReport(false, retentionDays, referencedUrlCount,
                            unreferenced.size(), orphanFiles.size(), skippedRecent,
                            recStat.records, deletedFiles, freed, sampleRecords, sampleOrphans);
                });
    }

    /**
     * 미참조 레코드 삭제 — variants(없으면 base) 파일 전부를 삭제 전 실크기 측정 후 삭제. 레코드 삭제.
     * Fix1: freedBytes 는 삭제 전 실파일 크기 합산(이전엔 base size_bytes 만 근사, variants 제외).
     * key 환원 불가(자사 /uploads 아님) 파일은 크기 0으로 집계하고 디스크 삭제도 건너뛴다.
     */
    private Mono<DeleteStat> deleteRecords(List<Media> records) {
        return Flux.fromIterable(records)
                .flatMap(m -> {
                    Set<String> urls = urlsOf(m);
                    return Flux.fromIterable(urls)
                            .flatMap(url -> {
                                var keyOpt = storageService.keyFor(url);
                                if (keyOpt.isEmpty()) {
                                    return Mono.just(new long[]{0L, 0L}); // [filesDeleted, bytes]
                                }
                                String key = keyOpt.get();
                                long fileSize = statSize(storageService, key);
                                return storageService.delete(key)
                                        .doOnSuccess(v -> log.info("미디어 GC 파일 삭제(레코드 {}): {} ({}B)",
                                                m.getId(), url, fileSize))
                                        .thenReturn(new long[]{1L, fileSize});
                            })
                            .reduce(new long[]{0L, 0L}, (a, b) -> new long[]{a[0] + b[0], a[1] + b[1]})
                            .flatMap(fileStat -> mediaRepository.deleteById(m.getId())
                                    .thenReturn(new long[]{1L, fileStat[0], fileStat[1]}));
                })
                .reduce(new DeleteStat(), (acc, arr) -> {
                    acc.records += arr[0];
                    acc.files += arr[1];
                    acc.bytes += arr[2];
                    return acc;
                });
    }

    /** 삭제 전 파일 크기 캡처(Fix1) — StorageService.sizeOf 에 위임(파일 없거나 오류 시 0). */
    private static long statSize(StorageService storageService, String key) {
        return storageService.sizeOf(key);
    }

    /** 순수 orphan 파일 삭제 — StorageService 경유(트래버설 차단). 삭제 경로 로그·바이트 합산. */
    private Mono<DeleteStat> deleteOrphanFiles(List<StorageService.StoredFile> files) {
        return Flux.fromIterable(files)
                .flatMap(f -> storageService.delete(f.key())
                        .thenReturn(f)
                        .doOnNext(x -> log.info("미디어 GC orphan 파일 삭제: {}", x.url())))
                .reduce(new DeleteStat(), (acc, f) -> {
                    acc.files++;
                    acc.bytes += f.sizeBytes();
                    return acc;
                });
    }

    /** media 의 모든 공개 url(base + variants). variants 가 비면 base 만. */
    private static Set<String> urlsOf(Media m) {
        Set<String> urls = new LinkedHashSet<>();
        if (m.getUrl() != null) {
            urls.add(m.getUrl());
        }
        if (m.getVariants() != null && m.getVariants().value() != null) {
            urls.addAll(m.getVariants().value().values());
        }
        return urls;
    }

    /** createdAt/mtime 이 cutoff 이후(=보존기간 미만)면 true. null 시각은 보호(=recent 취급). */
    private static boolean isRecent(OffsetDateTime ts, Instant cutoff) {
        return ts == null || ts.toInstant().isAfter(cutoff);
    }

    private static boolean isRecent(Instant ts, Instant cutoff) {
        return ts == null || ts.isAfter(cutoff);
    }

    /** orphan 분류 누산기. */
    private static final class OrphanResult {
        final List<StorageService.StoredFile> files = new ArrayList<>();
        long skippedRecent = 0;
    }

    /** 삭제 통계 누산기. */
    private static final class DeleteStat {
        long records = 0;
        long files = 0;
        long bytes = 0;
    }
}
