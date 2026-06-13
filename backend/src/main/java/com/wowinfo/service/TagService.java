package com.wowinfo.service;

import com.wowinfo.domain.projection.TagPopularity;
import com.wowinfo.repository.TagRepository;
import com.wowinfo.web.dto.TagWithCountDto;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.List;
import java.util.Locale;

/**
 * 공개 인기 태그 서비스 (api-spec §4.9, X-17).
 * <p>
 * 인기 = PUBLISHED 발행글 연결 수. {@code sort=popular}(기본, 연결수 DESC / name)·{@code name}(가나다)
 * 정렬을 분기하고, {@code limit}(기본 20, 최대 50)을 클램프한다. 발행글 0건 태그는 리포지토리에서
 * {@code HAVING COUNT > 0} 으로 이미 제외된다(thin 태그 차단).
 */
@Service
public class TagService {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 50;

    private final TagRepository tagRepository;

    public TagService(TagRepository tagRepository) {
        this.tagRepository = tagRepository;
    }

    /**
     * 인기 태그 목록.
     *
     * @param sort  {@code popular}(기본)|{@code name}. 미지정·미인식 값은 popular 로 처리.
     * @param limit 1~50, 기본 20. null·범위 밖은 클램프.
     */
    public Mono<List<TagWithCountDto>> listPopular(String sort, Integer limit) {
        int clamped = clampLimit(limit);
        boolean byName = "name".equalsIgnoreCase(normalize(sort));
        Flux<TagPopularity> rows = byName
                ? tagRepository.findByNameOrder(clamped)
                : tagRepository.findPopular(clamped);
        return rows.map(TagService::toDto).collectList();
    }

    private static String normalize(String sort) {
        return sort == null ? null : sort.trim().toLowerCase(Locale.ROOT);
    }

    private static int clampLimit(Integer limit) {
        if (limit == null) {
            return DEFAULT_LIMIT;
        }
        return Math.max(1, Math.min(MAX_LIMIT, limit));
    }

    private static TagWithCountDto toDto(TagPopularity t) {
        long count = t.postCount() == null ? 0L : t.postCount();
        return new TagWithCountDto(t.id(), t.slug(), t.name(), count);
    }
}
