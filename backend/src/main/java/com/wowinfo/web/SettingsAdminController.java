package com.wowinfo.web;

import com.wowinfo.service.admin.SettingsAdminService;
import com.wowinfo.web.dto.admin.settings.SiteSettingsDto;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 관리자 사이트 설정 API (api-spec §5.6) — SUPER_ADMIN 전용(SecurityConfig 권위 강제), 응답은 no-store.
 * <p>
 * 메타·스크립트·광고 키만 다룬다({@code home_layout}·{@code theme_config} 는 전용 엔드포인트). 키 화이트리스트·
 * {@code metaTag} 단일 {@code <meta>} 검증·전체 무효화는 서비스({@link SettingsAdminService})가 책임진다.
 */
@RestController
@RequestMapping("/api/admin/settings")
public class SettingsAdminController {

    private final SettingsAdminService settingsAdminService;

    public SettingsAdminController(SettingsAdminService settingsAdminService) {
        this.settingsAdminService = settingsAdminService;
    }

    /** 설정 조회 (§5.6) — 허용 키 화이트리스트 전체, no-store. */
    @GetMapping
    public Mono<ResponseEntity<SiteSettingsDto>> get() {
        return settingsAdminService.getSettings()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 설정 부분 갱신 (§5.6) — 200, 갱신된 전체. 변경 시 사이트 전체 무효화. */
    @PutMapping
    public Mono<ResponseEntity<SiteSettingsDto>> update(@RequestBody SiteSettingsDto req) {
        return settingsAdminService.updateSettings(req)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }
}
