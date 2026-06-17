package com.wowinfo.web;

import com.wowinfo.service.FooterService;
import com.wowinfo.web.dto.PublicFooterColumnDto;
import com.wowinfo.web.dto.PublicPageDto;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.util.List;

/**
 * 공개 푸터·페이지 API (M20.3) — 무인증 GET. ISR 캐시 대상이라 {@code Cache-Control}(public) 부여.
 * <p>
 * 고정 계약: {@code GET /api/footer} → {@code [{title, links:[{label, href}]}]}.
 * {@code GET /api/pages/{slug}} → {@code {slug, title, body}} (published=true 만, 미존재 404).
 */
@RestController
public class FooterController {

    private final FooterService footerService;

    public FooterController(FooterService footerService) {
        this.footerService = footerService;
    }

    @GetMapping("/api/footer")
    public Mono<ResponseEntity<List<PublicFooterColumnDto>>> footer() {
        return footerService.getFooter()
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }

    @GetMapping("/api/pages/{slug}")
    public Mono<ResponseEntity<PublicPageDto>> page(@PathVariable String slug) {
        return footerService.getPage(slug)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.PUBLIC_DEFAULT)
                        .body(body));
    }
}
