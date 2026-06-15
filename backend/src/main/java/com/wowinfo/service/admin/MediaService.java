package com.wowinfo.service.admin;

import com.wowinfo.domain.Media;
import com.wowinfo.domain.jsonb.UrlMap;
import com.wowinfo.repository.MediaRepository;
import com.wowinfo.service.upload.StorageService;
import com.wowinfo.web.dto.media.MediaItem;
import com.wowinfo.web.dto.media.MediaPage;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * 미디어 라이브러리 서비스 (M13) — dedup upsert·페이징 조회·ref-count 삭제.
 * <p>
 * 업로드(본문·커버/OG) 공통 경로가 {@link #recordOrReuse} 로 media 레코드를 dedup 기록한다(D1b). 라이브러리는
 * {@link #list} 로 created_at DESC 페이징(옵션 검색)을 제공하고, {@link #delete} 는 post.body LIKE 전수 검사로
 * 참조 중이면 409 차단·미참조면 디스크 variants 전부 + 레코드를 삭제한다(D5). 파일명은 {@link #sanitizeFilename}
 * 으로 경로구분자·제어문자 제거 + 120자 캡(D8). 저장 경로는 컨트롤러의 UUID 샤딩 key 라 트래버설과 무관하다.
 */
@Service
public class MediaService {

    /** 파일명 길이 캡(D8). */
    private static final int FILENAME_MAX = 120;

    private final MediaRepository mediaRepository;
    private final StorageService storageService;

    public MediaService(MediaRepository mediaRepository, StorageService storageService) {
        this.mediaRepository = mediaRepository;
        this.storageService = storageService;
    }

    /**
     * dedup upsert(D1b) — (contentHash, format) 으로 기존 레코드가 있으면 그대로 반환(파일 재저장 안 함),
     * 없으면 새 레코드 insert. 컨트롤러가 이미 디스크에 파일을 저장한 뒤 호출하는 전제다(기존 행이 있어도
     * 디스크 중복은 발생하지만 dedup 의 핵심 목적은 레코드·UUID 난립 방지이며, 동일 파일이면 컨트롤러가
     * 사전 조회로 저장 자체를 건너뛴다 — {@link #findExisting} 참고).
     */
    public Mono<Media> recordOrReuse(Media candidate) {
        return mediaRepository.findByContentHashAndFormat(candidate.getContentHash(), candidate.getFormat())
                .switchIfEmpty(Mono.defer(() -> mediaRepository.save(candidate)));
    }

    /** dedup 사전 조회(D1b) — 컨트롤러가 디스크 저장 전에 기존 레코드를 찾으면 저장을 건너뛴다. */
    public Mono<Media> findExisting(String contentHash, String format) {
        return mediaRepository.findByContentHashAndFormat(contentHash, format);
    }

    /** 새 레코드 저장(dedup 미스 시 컨트롤러가 직접 호출). */
    public Mono<Media> save(Media media) {
        return mediaRepository.save(media);
    }

    /**
     * 라이브러리 목록(GET) — created_at DESC, q 있으면 filename/alt ILIKE. bookmarkedOnly=true 면
     * 북마크된 것만(M17-D1), false 면 전체(필터 없음). q·페이징과 조합 가능.
     */
    public Mono<MediaPage> list(String q, int page, int size, boolean bookmarkedOnly) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        int offset = safePage * safeSize;
        Flux<MediaItem> items = mediaRepository.findPage(q, bookmarkedOnly, safeSize, offset).map(MediaService::toItem);
        return Mono.zip(items.collectList(), mediaRepository.countPage(q, bookmarkedOnly))
                .map(t -> {
                    long total = t.getT2();
                    boolean hasMore = (long) offset + t.getT1().size() < total;
                    return new MediaPage(t.getT1(), safePage, safeSize, total, hasMore);
                });
    }

    /** 북마크 토글(M17-D1) — 미존재 404. media.bookmarked 설정·저장 후 갱신된 레코드 반환. */
    public Mono<Media> setBookmark(Long id, boolean bookmarked) {
        return mediaRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(media -> {
                    media.setBookmarked(bookmarked);
                    return mediaRepository.save(media);
                });
    }

    /**
     * 삭제(DELETE, D5) — 미존재 404. 어느 글 본문에서든 url 참조 중이면 409. 미참조면 디스크 variants 전부
     * (+base url) 삭제 후 레코드 삭제. variants 가 비어 있으면 base url 만 대상으로 한다(GIF 원본 등).
     */
    public Mono<Void> delete(Long id) {
        return mediaRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(media -> mediaRepository.isReferencedByAnyPost(media.getUrl())
                        .flatMap(referenced -> {
                            if (referenced) {
                                return Mono.<Void>error(new ApiException(ErrorCode.CONFLICT,
                                        "다른 글에서 사용 중이라 삭제할 수 없습니다."));
                            }
                            return deleteFiles(media)
                                    .then(mediaRepository.deleteById(id));
                        }));
    }

    /** variants(없으면 base url) 의 모든 공개 URL 을 디스크 key 로 환원해 삭제(멱등). */
    private Mono<Void> deleteFiles(Media media) {
        java.util.Set<String> urls = new java.util.LinkedHashSet<>();
        if (media.getUrl() != null) {
            urls.add(media.getUrl());
        }
        if (media.getVariants() != null && media.getVariants().value() != null) {
            urls.addAll(media.getVariants().value().values());
        }
        return Flux.fromIterable(urls)
                .flatMap(url -> storageService.keyFor(url)
                        .map(storageService::delete)
                        .orElse(Mono.empty()))
                .then();
    }

    /**
     * original_filename 해석·살균(D8) — provided trim 후 비었으면 fallback(첨부 원본명). 경로 구분자({@code / \})·
     * 제어문자 제거, 길이 120자 캡. null/빈 결과는 null(메타 없음). 저장 경로엔 반영되지 않으므로 트래버설과 무관.
     */
    public static String resolveFilename(String provided, String fallback) {
        String chosen = (provided != null && !provided.trim().isEmpty()) ? provided : fallback;
        return sanitizeFilename(chosen);
    }

    /** 경로 구분자·제어문자 제거 + 120자 캡. 빈 결과는 null. */
    static String sanitizeFilename(String raw) {
        if (raw == null) {
            return null;
        }
        StringBuilder sb = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            // 경로 구분자(/ \) 와 제어문자(C0/DEL) 제거.
            if (c == '/' || c == '\\' || c < 0x20 || c == 0x7F) {
                continue;
            }
            sb.append(c);
        }
        String cleaned = sb.toString().trim();
        if (cleaned.isEmpty()) {
            return null;
        }
        if (cleaned.length() > FILENAME_MAX) {
            cleaned = cleaned.substring(0, FILENAME_MAX);
        }
        return cleaned;
    }

    /** 응답 포맷별 표준 확장자 — 'auto' 는 컨트롤러에서 이미 구체값으로 해석됨. */
    public static String formatOf(String requested, String baseExt) {
        // 저장된 base variant 의 ext 가 실제 포맷의 SSOT(webp/avif/jpg/png/gif). 요청값은 보조.
        return baseExt != null ? baseExt.toLowerCase(Locale.ROOT) : requested;
    }

    private static MediaItem toItem(Media m) {
        Map<String, String> variants = m.getVariants() == null
                ? Map.of() : new LinkedHashMap<>(m.getVariants().value());
        return new MediaItem(m.getId(), m.getUrl(), variants, m.getAlt(),
                m.getWidth(), m.getHeight(), m.getFormat(), m.getSizeBytes(),
                m.getOriginalFilename(), m.isBookmarked(), m.getCreatedAt());
    }

    /** Media → UrlMap 카리어(컨트롤러 저장용). */
    public static UrlMap toUrlMap(Map<String, String> variants) {
        return new UrlMap(variants);
    }
}
