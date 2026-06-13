package com.wowinfo.web.mapper;

import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;
import com.wowinfo.web.dto.CategoryDto;
import com.wowinfo.web.dto.admin.post.AdminPostSummary;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Post(+연관) → 관리자 응답 DTO 매핑 (api-spec §2.9).
 * <p>
 * 공개 {@link PostMapper} 와 분리 — 관리자 목록은 DRAFT·예약을 포함하고 {@code status}·{@code scheduled}·
 * {@code updatedAt} 등 관리 컬럼을 노출한다. {@code scheduled} 는 파생 필드
 * ({@code status=DRAFT AND published_at > now()} — X-3/D-6).
 */
public final class AdminPostMapper {

    private AdminPostMapper() {
    }

    /**
     * 관리자 목록 항목 (§2.9).
     *
     * @param viewCount    버퍼 가산 표시값(7.4)
     * @param overallScore {@code type=REVIEW} 평점(없으면 null)
     */
    public static AdminPostSummary toSummary(Post p, Category category, long viewCount, BigDecimal overallScore) {
        if (p == null) {
            return null;
        }
        CategoryDto cat = CategoryMapper.toDto(category);
        BigDecimal score = (p.getType() == PostType.REVIEW) ? overallScore : null;
        boolean scheduled = p.getStatus() == PostStatus.DRAFT
                && p.getPublishedAt() != null
                && p.getPublishedAt().isAfter(OffsetDateTime.now());
        return new AdminPostSummary(
                p.getId(),
                p.getSlug(),
                p.getType(),
                p.getTitle(),
                p.getDek(),
                cat,
                p.getCoverImage(),
                p.getCoverImageAlt(),
                p.getReadMinutes(),
                viewCount,
                p.getPublishedAt(),
                score,
                p.getStatus(),
                scheduled,
                p.getLayout(),
                p.getUpdatedAt());
    }
}
