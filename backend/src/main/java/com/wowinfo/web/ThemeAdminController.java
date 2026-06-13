package com.wowinfo.web;

import com.wowinfo.service.admin.ThemeAdminService;
import com.wowinfo.web.dto.ThemeConfigDto;
import com.wowinfo.web.dto.admin.theme.ThemeWriteRequest;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 관리자 테마 API (api-spec §5.8, X-2) — SUPER_ADMIN 전용(SecurityConfig 권위 강제), 응답은 no-store.
 * <p>
 * GET 은 공개와 동일(theme_config 6키 + category.color 조립 catColors), PUT 은 enum 검증 후 theme_config 6키만
 * 영속하고 catColors 는 category.color 로 write-through 한다(영속 안 함). 저장 시 전 페이지 무효화.
 * 검증·write-through·무효화는 서비스({@link ThemeAdminService})가 책임진다.
 */
@RestController
@RequestMapping("/api/admin/theme")
public class ThemeAdminController {

    private final ThemeAdminService themeAdminService;

    public ThemeAdminController(ThemeAdminService themeAdminService) {
        this.themeAdminService = themeAdminService;
    }

    /** 테마 조회 (§5.8) — no-store. */
    @GetMapping
    public Mono<ResponseEntity<ThemeConfigDto>> get() {
        return themeAdminService.getTheme()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 테마 저장 (§5.8) — 200, 갱신된 전체(write-through 반영). 저장 시 사이트 전체 무효화. */
    @PutMapping
    public Mono<ResponseEntity<ThemeConfigDto>> update(@RequestBody ThemeWriteRequest req) {
        return themeAdminService.updateTheme(req)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }
}
