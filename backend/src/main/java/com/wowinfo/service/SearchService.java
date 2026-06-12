package com.wowinfo.service;

import com.wowinfo.domain.Post;
import com.wowinfo.repository.PostRepository;
import com.wowinfo.repository.SearchQuery;
import com.wowinfo.repository.SearchSort;
import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.dto.PostSummary;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import com.wowinfo.web.support.Pagination;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 검색 서비스 (api-spec §4.6).
 * <p>
 * {@code q}(title·body ILIKE)·{@code tag} 중 최소 하나 필수(둘 다 없으면 422). PUBLISHED 발행글만 검색하며,
 * 결과는 {@link PostSummaryAssembler} 로 조립한다. 동적 렌더 대상이라 컨트롤러가 no-store 를 부여한다.
 */
@Service
public class SearchService {

    private final PostRepository postRepository;
    private final PostSummaryAssembler summaryAssembler;

    public SearchService(PostRepository postRepository, PostSummaryAssembler summaryAssembler) {
        this.postRepository = postRepository;
        this.summaryAssembler = summaryAssembler;
    }

    /**
     * 검색 (§4.6).
     *
     * @param q       검색어(nullable) — title·body ILIKE
     * @param tag     태그 slug(nullable)
     * @param sortRaw 정렬 문자열(relevance|latest|popular) — 잘못된 값 422
     */
    public Mono<PageResponse<PostSummary>> search(String q, String tag, String sortRaw,
                                                  Integer page, Integer size) {
        String query = normalize(q);
        String tagSlug = normalize(tag);
        if (query == null && tagSlug == null) {
            throw ApiException.validation(
                    ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("q", "검색어 또는 태그 중 하나는 필요합니다."));
        }
        SearchSort sort = parseSort(sortRaw);
        Pagination pg = Pagination.of(page, size);
        SearchQuery sq = new SearchQuery(query, tagSlug, sort, pg.size(), pg.offset());

        Mono<List<Post>> postsMono = postRepository.search(sq).collectList();
        Mono<Long> countMono = postRepository.countSearch(sq);

        return Mono.zip(postsMono, countMono).flatMap(tuple -> {
            List<Post> posts = tuple.getT1();
            long total = tuple.getT2();
            return summaryAssembler.assemble(posts)
                    .map(content -> PageResponse.of(content, pg.page(), pg.size(), total));
        });
    }

    private String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private SearchSort parseSort(String raw) {
        if (raw == null || raw.isBlank()) {
            return SearchSort.RELEVANCE;
        }
        try {
            return SearchSort.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw ApiException.validation(
                    ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("sort", "relevance, latest, popular 중 하나여야 합니다."));
        }
    }
}
