package com.wowinfo.service.cache;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.util.ArrayList;
import java.util.List;

/**
 * 캐시 무효화 발신부 구현 (api-spec §6.1, seo-rendering §6.2) — Next revalidate + Cloudflare purge 2단계.
 * <p>
 * 순서: ① revalidate webhook(태그/경로 정밀) → ② Cloudflare purge(글단위 URL 우선). 두 클라이언트 모두
 * 내부에서 실패를 흡수(onErrorResume)하므로 본 서비스가 반환하는 {@code Mono<Void>} 는 항상 정상
 * 완료한다 — 호출한 저장 트랜잭션이 무효화 실패로 깨지지 않는다(장애 격리).
 */
@Service
public class CacheInvalidationServiceImpl implements CacheInvalidationService {

    private static final Logger log = LoggerFactory.getLogger(CacheInvalidationServiceImpl.class);

    /** 글 상세/카테고리 경로 URL 조립용 — 공개 프론트 origin(purge files 절대 URL 에 필요). */
    private static final String PUBLIC_ORIGIN = "https://wowinfo.example"; // prod 도메인은 인프라에서 치환

    private final RevalidateClient revalidateClient;
    private final CloudflarePurgeClient cloudflarePurgeClient;

    public CacheInvalidationServiceImpl(RevalidateClient revalidateClient,
                                        CloudflarePurgeClient cloudflarePurgeClient) {
        this.revalidateClient = revalidateClient;
        this.cloudflarePurgeClient = cloudflarePurgeClient;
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
        List<String> purgeUrls = new ArrayList<>();
        for (String p : paths) {
            purgeUrls.add(PUBLIC_ORIGIN + p);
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
