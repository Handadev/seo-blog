package com.wowinfo.web;

import com.wowinfo.service.PublicSettingsService;
import com.wowinfo.web.dto.PublicSettingsDto;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 공개 사이트 설정 API (api-spec §5.6 공개 대응, data-model §4.8 X-24) — 무인증 읽기 전용 GET {@code /api/settings}.
 * <p>
 * 공개 페이지 레이아웃이 메타·애널리틱스·스크립트·AdSense·ads.txt 를 코드 배포 없이 반영하기 위해 호출한다.
 * 관리자 GET {@code /api/admin/settings}(SUPER_ADMIN·no-store)와 별개의 공개 엔드포인트로, 노출 키만 담는
 * {@link PublicSettingsDto} 만 반환한다(비밀 없음). SecurityConfig 의 {@code anyExchange().permitAll} 로 무인증 허용.
 * 설정 변경 시 사이트 전체 무효화(admin 서비스 책임)와 정합하도록 짧은 public 캐시만 둔다.
 */
@RestController
@RequestMapping("/api/settings")
public class PublicSettingsController {

    private final PublicSettingsService publicSettingsService;

    public PublicSettingsController(PublicSettingsService publicSettingsService) {
        this.publicSettingsService = publicSettingsService;
    }

    /** 공개 설정 조회 — 노출 키 전체, 짧은 public 캐시(상위 캐시·ISR 활용). */
    @GetMapping
    public Mono<ResponseEntity<PublicSettingsDto>> get() {
        return publicSettingsService.getPublicSettings()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }
}
