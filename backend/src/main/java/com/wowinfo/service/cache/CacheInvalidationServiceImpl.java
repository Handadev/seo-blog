package com.wowinfo.service.cache;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.List;

/**
 * 캐시 무효화 발신부 구현 (api-spec §6.1, seo-rendering §6.2) — Next revalidate + Cloudflare purge 2단계.
 * <p>
 * 순서: ① revalidate webhook(태그/경로 정밀) → ② Cloudflare purge(글단위 URL 우선). 두 클라이언트 모두
 * 내부에서 실패를 흡수(onErrorResume)하므로 본 서비스가 반환하는 {@code Mono<Void>} 는 항상 정상
 * 완료한다 — 호출한 저장 트랜잭션이 무효화 실패로 깨지지 않는다(장애 격리).
 * <p>
 * <b>공개 origin</b>: Cloudflare 는 절대 URL 로만 글단위 purge 가 가능하므로 공개 도메인을 알아야 한다.
 * {@code app.site.url}(= SITE_URL, M9 멀티브랜드 도메인 SSOT — 프론트 {@code lib/site.ts} 와 동일 변수)을
 * 주입받는다. 프론트의 {@code `${SITE_URL}${path}`} 와 같은 의미로 이어 붙이므로 서브패스 SITE_URL 도 정합한다.
 * 미설정/형식오류면 <b>Cloudflare purge 만 건너뛴다</b>(revalidate 는 상대경로라 정상) — 쓰레기 URL 을
 * Cloudflare API 에 보내지 않는다.
 */
@Service
public class CacheInvalidationServiceImpl implements CacheInvalidationService {

    private static final Logger log = LoggerFactory.getLogger(CacheInvalidationServiceImpl.class);

    private final RevalidateClient revalidateClient;
    private final CloudflarePurgeClient cloudflarePurgeClient;

    /** 글단위 purge URL 조립용 공개 origin(후행 / 제거). 미설정/형식오류면 빈 문자열 = purge 건너뜀. */
    private final String publicOrigin;

    public CacheInvalidationServiceImpl(RevalidateClient revalidateClient,
                                        CloudflarePurgeClient cloudflarePurgeClient,
                                        @Value("${app.site.url:}") String siteUrl) {
        this.revalidateClient = revalidateClient;
        this.cloudflarePurgeClient = cloudflarePurgeClient;
        this.publicOrigin = normalizeOrigin(siteUrl);
        if (this.publicOrigin.isEmpty()) {
            log.warn("app.site.url(SITE_URL) 미설정/형식오류 — Cloudflare 글단위 URL purge 를 건너뜁니다. "
                    + "ISR revalidate 는 상대경로라 정상 동작하지만, 엣지 캐시는 TTL 만료까지 옛 HTML 을 서빙합니다. "
                    + "값={}", siteUrl);
        }
    }

    /**
     * SITE_URL → purge URL 조립용 origin. 후행 슬래시를 제거해 {@code origin + "/posts/x"} 가 {@code //} 로
     * 깨지지 않게 한다. scheme(http/https)·host 가 없거나 파싱 불가면 빈 문자열(=purge 비활성).
     * 경로 접두는 허용한다 — 프론트가 {@code `${SITE_URL}${path}`} 로 절대 URL 을 만드는 것과 같은 규칙.
     */
    private static String normalizeOrigin(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String s = raw.trim();
        while (s.endsWith("/")) {
            s = s.substring(0, s.length() - 1);
        }
        try {
            URI uri = new URI(s);
            String scheme = uri.getScheme();
            if (uri.getHost() == null || scheme == null) {
                return "";
            }
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                return "";
            }
            if (uri.getQuery() != null || uri.getFragment() != null) {
                return "";
            }
        } catch (URISyntaxException e) {
            return "";
        }
        return s;
    }

    @Override
    public Mono<Void> onPostMutated(String slug, String categorySlug, String oldSlug, boolean isDelete) {
        // revalidate 태그: 목록계(posts) + 글 단위(post:{slug}), slug 변경이면 옛 글 태그도.
        List<String> tags = new ArrayList<>();
        tags.add("posts");
        tags.add("post:" + slug);
        if (oldSlug != null && !oldSlug.isBlank() && !oldSlug.equals(slug)) {
            tags.add("post:" + oldSlug);
        }
        // revalidate 경로: 홈 + 글 상세 + (카테고리 있으면) 카테고리 목록. 옛 slug 경로도 함께.
        List<String> paths = new ArrayList<>();
        paths.add("/");
        paths.add("/posts/" + slug);
        if (oldSlug != null && !oldSlug.isBlank() && !oldSlug.equals(slug)) {
            paths.add("/posts/" + oldSlug);
        }
        if (categorySlug != null && !categorySlug.isBlank()) {
            paths.add("/category/" + categorySlug);
        }

        // Cloudflare 글단위 URL purge(절대 URL). 삭제도 동일 — 옛 HTML 을 엣지에서 즉시 제거.
        // origin 미설정이면 빈 목록 → purgeUrls 가 no-op(쓰레기 URL 미전송). 부팅 시 WARN 으로 고지됨.
        List<String> purgeUrls = new ArrayList<>();
        if (!publicOrigin.isEmpty()) {
            for (String p : paths) {
                purgeUrls.add(publicOrigin + p);
            }
        }

        log.debug("onPostMutated slug={} category={} oldSlug={} delete={}",
                slug, categorySlug, oldSlug, isDelete);
        return revalidateClient.revalidate(tags, paths, false)
                .then(cloudflarePurgeClient.purgeUrls(purgeUrls));
    }

    @Override
    public Mono<Void> onListMetaChanged(String reason) {
        // 카테고리 칩 색·순서·태그 병합 → 목록계 통째 무효화(posts + category:all + tag:all). 글단위 URL 특정
        // 불가하므로 Cloudflare 는 건드리지 않고 ISR/fetch 태그 무효화에 맡긴다(전체 purge 지양).
        log.debug("onListMetaChanged reason={}", reason);
        List<String> tags = List.of("posts", "category:all", "tag:all");
        List<String> paths = List.of("/");
        return revalidateClient.revalidate(tags, paths, false);
    }

    @Override
    public Mono<Void> invalidateAll(String reason) {
        // 테마/설정/홈레이아웃 → 전 페이지 토큰·주입 영향. 루트 레이아웃 전체 revalidate + Cloudflare 전체 purge.
        log.info("invalidateAll reason={}", reason);
        List<String> tags = List.of("posts", "category:all", "tag:all", "home-layout", "theme");
        List<String> paths = List.of("/");
        return revalidateClient.revalidate(tags, paths, true)
                .then(cloudflarePurgeClient.purgeEverything());
    }
}
