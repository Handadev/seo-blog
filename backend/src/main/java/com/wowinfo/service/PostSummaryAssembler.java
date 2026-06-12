package com.wowinfo.service;

import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.domain.enums.PostType;
import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.repository.PostRepository;
import com.wowinfo.web.dto.PostSummary;
import com.wowinfo.web.mapper.PostMapper;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Post[] → PostSummary[] 조립기 (api-spec §2.1) — 목록·랭킹·검색이 공유.
 * <p>
 * category 와 REVIEW 별점(overall_score)을 각각 한 번의 배치 조회로 모아 N+1 을 피한다. 입력 순서를 보존한다.
 */
@Component
public class PostSummaryAssembler {

    private final PostRepository postRepository;
    private final CategoryRepository categoryRepository;

    public PostSummaryAssembler(PostRepository postRepository, CategoryRepository categoryRepository) {
        this.postRepository = postRepository;
        this.categoryRepository = categoryRepository;
    }

    public Mono<List<PostSummary>> assemble(List<Post> posts) {
        if (posts.isEmpty()) {
            return Mono.just(List.of());
        }
        List<Long> categoryIds = posts.stream().map(Post::getCategoryId).distinct().toList();
        List<Long> reviewIds = posts.stream()
                .filter(p -> p.getType() == PostType.REVIEW)
                .map(Post::getId).toList();

        Mono<Map<Long, Category>> categoriesMono = categoryRepository.findAllById(categoryIds)
                .collectMap(Category::getId);
        Mono<Map<Long, BigDecimal>> scoresMono = postRepository.findOverallScores(reviewIds);

        return Mono.zip(categoriesMono, scoresMono).map(t -> {
            Map<Long, Category> categories = t.getT1();
            Map<Long, BigDecimal> scores = t.getT2();
            return posts.stream()
                    .map(p -> PostMapper.toSummary(
                            p,
                            categories.get(p.getCategoryId()),
                            scores.get(p.getId())))
                    .toList();
        });
    }
}
