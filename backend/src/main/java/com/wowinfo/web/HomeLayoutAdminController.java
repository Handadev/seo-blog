package com.wowinfo.web;

import com.wowinfo.service.admin.HomeLayoutAdminService;
import com.wowinfo.web.dto.HomeLayoutDto;
import com.wowinfo.web.dto.admin.home.HomeLayoutWriteRequest;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 관리자 홈 레이아웃 API (api-spec §5.7) — SUPER_ADMIN 전용(SecurityConfig 권위 강제), 응답은 no-store.
 * <p>
 * GET 은 관리용(전체 블록 포함), PUT 은 블록 type·opts 화이트리스트 검증 후 저장 + 전체 무효화한다.
 * 검증·무효화는 서비스({@link HomeLayoutAdminService})가 책임진다.
 */
@RestController
@RequestMapping("/api/admin/home-layout")
public class HomeLayoutAdminController {

    private final HomeLayoutAdminService homeLayoutAdminService;

    public HomeLayoutAdminController(HomeLayoutAdminService homeLayoutAdminService) {
        this.homeLayoutAdminService = homeLayoutAdminService;
    }

    /** 홈 레이아웃 조회 (§5.7) — 전체 블록(enabled=false 포함), no-store. */
    @GetMapping
    public Mono<ResponseEntity<HomeLayoutDto>> get() {
        return homeLayoutAdminService.getHomeLayout()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /** 홈 레이아웃 저장 (§5.7) — 200, 갱신된 전체. 저장 시 홈/전 페이지 무효화. */
    @PutMapping
    public Mono<ResponseEntity<HomeLayoutDto>> update(@RequestBody HomeLayoutWriteRequest req) {
        return homeLayoutAdminService.updateHomeLayout(req)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }
}
