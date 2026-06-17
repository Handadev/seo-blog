package com.wowinfo.web.mapper;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.domain.ReviewDetail;
import com.wowinfo.domain.Tag;
import com.wowinfo.domain.enums.PostType;
import com.wowinfo.web.dto.AuthorPublicDto;
import com.wowinfo.web.dto.CategoryDto;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.dto.PostSummary;
import com.wowinfo.web.dto.ReviewDetailDto;
import com.wowinfo.web.dto.TagDto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Post(+연관) → 응답 DTO 매핑 (api-spec §2.1·§2.2).
 * <p>
 * 민감 필드를 포함하지 않도록, 연관 엔티티는 각 공용 매퍼({@link CategoryMapper}/{@link TagMapper}/
 * {@link AuthorMapper}/{@link ReviewDetailMapper})를 거친다. {@code viewCount} 는 영속분 스냅샷이며
 * 표시값 버퍼 가산(7.4)은 M5 에서 별도 합산한다(현재 자리만).
 */
public final class PostMapper {

    private PostMapper() {
    }

    /**
     * 목록 카드용 요약 (§2.1).
     *
     * @param overallScore {@code type=REVIEW} 의 평점(없으면 null). ARTICLE 은 항상 null.
     */
    public static PostSummary toSummary(Post p, Category category, BigDecimal overallScore) {
        if (p == null) {
            return null;
        }
        CategoryDto cat = CategoryMapper.toDto(category);
        BigDecimal score = (p.getType() == PostType.REVIEW) ? overallScore : null;
        return new PostSummary(
                p.getId(),
                p.getSlug(),
                p.getType(),
                p.getTitle(),
                p.getDek(),
                cat,
                p.getCoverImage(),
                p.getCoverImageAlt(),
                p.getCoverFocusX(),
                p.getCoverFocusY(),
                p.getReadMinutes(),
                p.getViewCount(),
                p.getPublishedAt(),
                score);
    }

    /**
     * 글 상세 (§2.2).
     *
     * @param review        {@code type=REVIEW} 일 때만 non-null, 아니면 null
     * @param forceNoIndex  DRAFT/프리뷰 noindex 강제 — true 면 robotsIndex 를 false 로 덮어쓴다.
     */
    public static PostDetail toDetail(Post p,
                                      Category category,
                                      List<Tag> tags,
                                      AdminUser author,
                                      ReviewDetail review,
                                      boolean forceNoIndex) {
        if (p == null) {
            return null;
        }
        CategoryDto cat = CategoryMapper.toDto(category);
        List<TagDto> tagDtos = (tags == null ? List.<Tag>of() : tags).stream()
                .map(TagMapper::toDto)
                .toList();
        AuthorPublicDto authorDto = AuthorMapper.toPublic(author);
        ReviewDetailDto reviewDto =
                (p.getType() == PostType.REVIEW) ? ReviewDetailMapper.toDto(review) : null;

        boolean robotsIndex = !forceNoIndex && Boolean.TRUE.equals(p.getRobotsIndex());

        return new PostDetail(
                p.getId(),
                p.getSlug(),
                p.getType(),
                p.getStatus(),
                p.getLayout(),
                p.getTitle(),
                p.getDek(),
                p.getBody(),
                p.getCoverImage(),
                p.getCoverImageAlt(),
                p.getCoverFocusX(),
                p.getCoverFocusY(),
                cat,
                tagDtos,
                authorDto,
                p.getAuthorName(),
                p.getReadMinutes(),
                p.getViewCount(),
                p.getPublishedAt(),
                p.getUpdatedAt(),
                p.getMetaTitle(),
                p.getMetaDescription(),
                p.getOgImage(),
                p.getCanonicalUrl(),
                robotsIndex,
                reviewDto);
    }
}
