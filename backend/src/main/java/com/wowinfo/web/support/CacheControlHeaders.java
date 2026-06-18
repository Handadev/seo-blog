package com.wowinfo.web.support;

import com.wowinfo.web.dto.admin.settings.CacheConfig;
import org.springframework.http.CacheControl;

import java.time.Duration;

/**
 * 공개 GET 응답의 {@code Cache-Control} 표준값 (api-spec §1.8).
 * <p>
 * 콘텐츠(장기)·인기순위(단기) max-age 는 운영자가 관리자에서 조정한 {@code cache_config} 로 런타임에 바뀐다.
 * {@link com.wowinfo.service.cache.CacheConfigProvider} 가 기동 시·주기적으로 {@link #update}로 현재값을
 * 주입한다(요청 경로에 DB 조회를 추가하지 않도록 volatile 스냅샷). 미주입/기동 직후엔 {@link CacheConfig#DEFAULT}.
 * 검색·조회수·프리뷰 등은 {@link #NO_STORE} 를 개별 지정한다(설정 무관).
 */
public final class CacheControlHeaders {

    private CacheControlHeaders() {
    }

    private static volatile int postMaxAgeSeconds = CacheConfig.DEFAULT.postMaxAge();
    private static volatile int rankingMaxAgeSeconds = CacheConfig.DEFAULT.rankingMaxAge();

    /** 캐시 금지(검색·조회수·프리뷰·관리자 응답). */
    public static final CacheControl NO_STORE = CacheControl.noStore();

    /** CacheConfigProvider 전용 — 현재 TTL 스냅샷 갱신(요청 처리 중엔 호출 안 함). */
    public static void update(int postMaxAge, int rankingMaxAge) {
        postMaxAgeSeconds = postMaxAge;
        rankingMaxAgeSeconds = rankingMaxAge;
    }

    /** 콘텐츠(목록·상세·카테고리·태그·테마 등) 공개 캐시 — postMaxAge(장기). */
    public static CacheControl postDefault() {
        return CacheControl.maxAge(Duration.ofSeconds(postMaxAgeSeconds)).cachePublic();
    }

    /** 인기순위(조회수 기반) 공개 캐시 — rankingMaxAge(단기). */
    public static CacheControl ranking() {
        return CacheControl.maxAge(Duration.ofSeconds(rankingMaxAgeSeconds)).cachePublic();
    }
}
