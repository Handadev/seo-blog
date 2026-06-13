package com.wowinfo.service;

import com.wowinfo.repository.PostRedirectRepository;
import com.wowinfo.web.error.ApiException;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

/**
 * slug 리다이렉트 조회 서비스 (api-spec §4.10, X-6/X-15).
 * <p>
 * {@code old_slug → post.slug} 조인으로 항상 현재 slug 를 1회 조회로 반환한다(체인 해소). 매핑이 없거나
 * 대상 글이 PUBLISHED 가 아니면(DRAFT/예약/삭제) → 404 RESOURCE_NOT_FOUND. 301 수행 주체는 프론트.
 */
@Service
public class RedirectService {

    private final PostRedirectRepository postRedirectRepository;

    public RedirectService(PostRedirectRepository postRedirectRepository) {
        this.postRedirectRepository = postRedirectRepository;
    }

    /**
     * 옛 slug → 현재 slug.
     *
     * @return 현재 slug. 매핑 없음·대상 비공개 시 {@link ApiException} RESOURCE_NOT_FOUND.
     */
    public Mono<String> resolveCurrentSlug(String oldSlug) {
        return postRedirectRepository.findCurrentSlugByOldSlug(oldSlug)
                .switchIfEmpty(Mono.error(ApiException.resourceNotFound()));
    }
}
