package com.wowinfo.service.admin;

import com.wowinfo.domain.Media;
import com.wowinfo.domain.jsonb.UrlMap;
import com.wowinfo.repository.MediaRepository;
import com.wowinfo.service.upload.StorageService;
import com.wowinfo.web.dto.media.MediaItem;
import com.wowinfo.web.dto.media.MediaPage;
import com.wowinfo.web.dto.media.MediaStats;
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

    /** alt 텍스트 길이 캡(M24.1 — HTML 태그 금지·trim 후 초과분 절삭). */
    private static final int ALT_MAX = 500;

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
        return list(q, page, size, bookmarkedOnly, null, null);
    }

    /**
     * 라이브러리 목록(GET, M24.1) — sort·format 파라미터 추가. sort=new|old|name|size(기본 new),
     * format 있으면 format = :format AND 결합. 기존 q·bookmarkedOnly·페이징과 AND 합성.
     */
    public Mono<MediaPage> list(String q, int page, int size, boolean bookmarkedOnly,
                                String sort, String format) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        int offset = safePage * safeSize;
        Flux<MediaItem> items = mediaRepository.findPage(q, bookmarkedOnly, sort, format, safeSize, offset)
                .map(MediaService::toItem);
        return Mono.zip(items.collectList(), mediaRepository.countPage(q, bookmarkedOnly, sort, format))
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
     * alt 수정(M24.1) — 미존재 404. 살균: 태그 금지(텍스트만)·trim·길이 캡({@link #ALT_MAX}). 빈 문자열은
     * null 로 정규화해 저장한다(공백만인 alt 차단). 저장 후 갱신된 레코드 반환.
     */
    public Mono<Media> setAlt(Long id, String alt) {
        String sanitized = sanitizeAlt(alt);
        return mediaRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()))
                .flatMap(media -> {
                    media.setAlt(sanitized);
                    return mediaRepository.save(media);
                });
    }

    /**
     * alt 텍스트 살균 — HTML 태그 및 위험 태그 내용(script·style) 제거·제어문자 제거·trim·길이 캡. 빈 결과는 null.
     * XSS 위협 제거: alt 는 img 속성에만 사용되지만 저장본 오용 차단 목적으로 태그 및 스크립트 내용 금지.
     * <p>
     * <b>보안 불변식</b>: 이 메서드의 출력은 항상 React 자동 이스케이프 또는 {@code HtmlSanitizer}(Jsoup) 재살균을
     * 거치는 경로에서만 렌더링해야 한다. 서버가 alt 값을 RSS·OG·raw-HTML 보간 등으로 직접 삽입하는 지점이 생기면
     * 반드시 Jsoup 재살균을 추가해야 한다(향후 회귀 방어). 정규식 {@code <[^>]*>} 는 닫는 {@code >} 가 없는
     * 미닫힘 태그(예: {@code <img src=x onerror=...})를 거르지 못하지만, 이 불변식(소비처 재살균) 이 보장되는 한
     * 익스플로잇으로 이어지지 않는다.
     */
    static String sanitizeAlt(String raw) {
        if (raw == null) {
            return null;
        }
        // script·style 태그와 그 내용 전체 제거(대소문자 무시, DOTALL).
        String noScript = raw.replaceAll("(?si)<script[^>]*>.*?</script>", "")
                             .replaceAll("(?si)<style[^>]*>.*?</style>", "");
        // 나머지 HTML 태그 제거(< … > 구간 삭제).
        String stripped = noScript.replaceAll("<[^>]*>", "");
        // 제어문자(C0/DEL) 제거.
        StringBuilder sb = new StringBuilder(stripped.length());
        for (int i = 0; i < stripped.length(); i++) {
            char c = stripped.charAt(i);
            if (c >= 0x20 && c != 0x7F) {
                sb.append(c);
            }
        }
        String cleaned = sb.toString().trim();
        if (cleaned.isEmpty()) {
            return null;
        }
        if (cleaned.length() > ALT_MAX) {
            cleaned = cleaned.substring(0, ALT_MAX);
        }
        return cleaned;
    }

    /**
     * 미디어 통계(M24.2) — count(*)·SUM(size_bytes)(base 합산). 참조 스캔 없음(결정 로그 2026-06-25).
     * 빈 테이블이면 0/0.
     */
    public Mono<MediaStats> stats() {
        return mediaRepository.countAndSumBytes()
                .map(arr -> new MediaStats(arr[0], arr[1]));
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
