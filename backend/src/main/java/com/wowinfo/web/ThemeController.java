package com.wowinfo.web;

import com.wowinfo.service.ThemeService;
import com.wowinfo.web.dto.HomeLayoutDto;
import com.wowinfo.web.dto.ThemeConfigDto;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 공개 홈 레이아웃·테마 API (api-spec §4.7·§4.8) — 무인증 GET.
 * <p>
 * 둘 다 ISR 캐시 대상이라 {@code Cache-Control}(public) 을 부여한다. 변경 시 on-demand revalidation 으로
 * 갱신한다(테마는 전 페이지 영향).
 */
@RestController
public class ThemeController {

    private final ThemeService themeService;

    public ThemeController(ThemeService themeService) {
        this.themeService = themeService;
    }

    /** 홈 블록 구성 (§4.7). enabled=false·기간 밖 ad 블록도 포함(필터는 프론트). */
    @GetMapping("/api/home-layout")
    public Mono<ResponseEntity<HomeLayoutDto>> homeLayout() {
        return themeService.getHomeLayout()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }

    /** 사이트 테마 (§4.8). catColors 는 category.color 에서 조립(X-2). */
    @GetMapping("/api/theme")
    public Mono<ResponseEntity<ThemeConfigDto>> theme() {
        return themeService.getTheme()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }
}
