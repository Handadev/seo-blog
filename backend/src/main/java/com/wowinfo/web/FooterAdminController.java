package com.wowinfo.web;

import com.wowinfo.service.admin.FooterAdminService;
import com.wowinfo.web.dto.admin.footer.AdminFooterGroupDto;
import com.wowinfo.web.dto.admin.footer.AdminFooterLinkDto;
import com.wowinfo.web.dto.admin.footer.FooterGroupWriteRequest;
import com.wowinfo.web.dto.admin.footer.FooterLinkWriteRequest;
import com.wowinfo.web.dto.admin.footer.ReorderRequest;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.util.List;

/**
 * 관리자 푸터 메뉴 API (M20.3) — EDITOR↑(SecurityConfig 강제), 응답은 no-store.
 * <p>
 * 그룹·링크 CRUD + 원자적 재정렬. {@code /order} 는 {@code /{id}} 보다 먼저 선언해 더 구체적 경로가 우선 매핑되게
 * 한다(카테고리 패턴). 검증·CASCADE·캐시 무효화는 {@link FooterAdminService} 가 책임진다.
 */
@RestController
@RequestMapping("/api/admin/footer")
public class FooterAdminController {

    private final FooterAdminService footerAdminService;

    public FooterAdminController(FooterAdminService footerAdminService) {
        this.footerAdminService = footerAdminService;
    }

    // ─────────────────────────────── 그룹 ───────────────────────────────

    @GetMapping("/groups")
    public Mono<ResponseEntity<List<AdminFooterGroupDto>>> listGroups() {
        return footerAdminService.listGroups().collectList()
                .map(body -> ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(body));
    }

    @PostMapping("/groups")
    public Mono<ResponseEntity<AdminFooterGroupDto>> createGroup(@RequestBody FooterGroupWriteRequest req) {
        return footerAdminService.createGroup(req)
                .map(dto -> ResponseEntity.created(URI.create("/api/admin/footer/groups/" + dto.id()))
                        .cacheControl(CacheControlHeaders.NO_STORE).body(dto));
    }

    @PutMapping("/groups/order")
    public Mono<ResponseEntity<List<AdminFooterGroupDto>>> reorderGroups(@RequestBody ReorderRequest req) {
        return footerAdminService.reorderGroups(req)
                .map(body -> ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(body));
    }

    @PutMapping("/groups/{id}")
    public Mono<ResponseEntity<AdminFooterGroupDto>> updateGroup(@PathVariable Long id,
                                                                 @RequestBody FooterGroupWriteRequest req) {
        return footerAdminService.updateGroup(id, req)
                .map(dto -> ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(dto));
    }

    @DeleteMapping("/groups/{id}")
    public Mono<ResponseEntity<Void>> deleteGroup(@PathVariable Long id) {
        return footerAdminService.deleteGroup(id)
                .thenReturn(ResponseEntity.noContent().cacheControl(CacheControlHeaders.NO_STORE).<Void>build());
    }

    // ─────────────────────────────── 링크 ───────────────────────────────

    /** 링크 목록 — {@code ?groupId} 로 그룹 한정, 미지정이면 전체. */
    @GetMapping("/links")
    public Mono<ResponseEntity<List<AdminFooterLinkDto>>> listLinks(
            @RequestParam(name = "groupId", required = false) Long groupId) {
        return footerAdminService.listLinks(groupId).collectList()
                .map(body -> ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(body));
    }

    @PostMapping("/links")
    public Mono<ResponseEntity<AdminFooterLinkDto>> createLink(@RequestBody FooterLinkWriteRequest req) {
        return footerAdminService.createLink(req)
                .map(dto -> ResponseEntity.created(URI.create("/api/admin/footer/links/" + dto.id()))
                        .cacheControl(CacheControlHeaders.NO_STORE).body(dto));
    }

    @PutMapping("/links/order")
    public Mono<ResponseEntity<List<AdminFooterLinkDto>>> reorderLinks(@RequestBody ReorderRequest req) {
        return footerAdminService.reorderLinks(req)
                .map(body -> ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(body));
    }

    @PutMapping("/links/{id}")
    public Mono<ResponseEntity<AdminFooterLinkDto>> updateLink(@PathVariable Long id,
                                                               @RequestBody FooterLinkWriteRequest req) {
        return footerAdminService.updateLink(id, req)
                .map(dto -> ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(dto));
    }

    @DeleteMapping("/links/{id}")
    public Mono<ResponseEntity<Void>> deleteLink(@PathVariable Long id) {
        return footerAdminService.deleteLink(id)
                .thenReturn(ResponseEntity.noContent().cacheControl(CacheControlHeaders.NO_STORE).<Void>build());
    }
}
