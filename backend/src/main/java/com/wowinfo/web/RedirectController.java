package com.wowinfo.web;

import com.wowinfo.service.RedirectService;
import com.wowinfo.web.dto.RedirectResultDto;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.time.Duration;

/**
 * 공개 slug 리다이렉트 조회 API (api-spec §4.10, X-6/X-15) — 무인증 GET.
 * <p>
 * 글 상세 404 폴백 시에만 호출되며 매핑은 사실상 불변이라 장기 캐시를 허용한다. 매핑 없음·대상 비공개는
 * 404 RESOURCE_NOT_FOUND(서비스). 301 수행은 프론트.
 */
@RestController
@RequestMapping("/api/redirects")
public class RedirectController {

    /** 매핑은 사실상 불변 — 장기 public 캐시(1일). slug 재변경 시 옛 URL purge 가 무효화. */
    private static final CacheControl LONG_LIVED =
            CacheControl.maxAge(Duration.ofDays(1)).cachePublic();

    private final RedirectService redirectService;

    public RedirectController(RedirectService redirectService) {
        this.redirectService = redirectService;
    }

    /** 옛 slug → 현재 slug. 응답 {@code {oldSlug, slug}}. */
    @GetMapping("/{oldSlug}")
    public Mono<ResponseEntity<RedirectResultDto>> resolve(@PathVariable String oldSlug) {
        return redirectService.resolveCurrentSlug(oldSlug)
                .map(slug -> ResponseEntity.ok()
                        .cacheControl(LONG_LIVED)
                        .body(new RedirectResultDto(oldSlug, slug)));
    }
}
