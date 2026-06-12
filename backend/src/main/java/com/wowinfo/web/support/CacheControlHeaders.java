package com.wowinfo.web.support;

import org.springframework.http.CacheControl;

import java.time.Duration;

/**
 * 공개 GET 응답의 {@code Cache-Control} 표준값 (api-spec §1.8).
 * <p>
 * 상위 캐시(Cloudflare·ISR) 활용을 위한 보수적 기본값을 제공한다. 정밀 max-age·revalidate 매트릭스는
 * seo-rendering(9장)에서 엔드포인트별로 조정한다. 검색·조회수 등은 {@link #NO_STORE} 를 개별 지정한다.
 */
public final class CacheControlHeaders {

    private CacheControlHeaders() {
    }

    /** 일반 공개 GET(목록·상세·카테고리·태그 등) — 보수적 60초 public 캐시. */
    public static final CacheControl PUBLIC_DEFAULT =
            CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();

    /** 랭킹 등 시간 기반 갱신 권장(5~10분) 자원 — 5분. */
    public static final CacheControl PUBLIC_RANKING =
            CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic();

    /** 검색·조회수·프리뷰 등 캐시 금지 자원. */
    public static final CacheControl NO_STORE = CacheControl.noStore();
}
