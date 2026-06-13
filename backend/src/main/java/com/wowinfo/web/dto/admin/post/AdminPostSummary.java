package com.wowinfo.web.dto.admin.post;

import com.wowinfo.domain.enums.PostLayout;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * 관리자 글 목록 항목 (api-spec §2.9) — {@code GET /api/admin/posts}(§5.1.4) 응답.
 * <p>
 * 공개 {@code PostSummary}(2.1) 전 필드에 관리 컬럼({@code status}·{@code scheduled}·{@code layout}·
 * {@code updatedAt})을 더한 형태. DRAFT·예약 포함. {@code scheduled} 는 파생 필드
 * ({@code status=DRAFT AND published_at > now()} — X-3/D-6).
 *
 * @param viewCount    버퍼 가산 표시값(7.4) — 서비스가 DB값 + 버퍼 잔량으로 합산
 * @param overallScore {@code type=REVIEW} 평점(없으면 null), ARTICLE 은 항상 null
 */
public record AdminPostSummary(
        Long id,
        String slug,
        PostType type,
        String title,
        String dek,
        com.wowinfo.web.dto.CategoryDto category,
        String coverImage,
        String coverImageAlt,
        Integer readMinutes,
        Long viewCount,
        OffsetDateTime publishedAt,
        BigDecimal overallScore,
        PostStatus status,
        boolean scheduled,
        PostLayout layout,
        OffsetDateTime updatedAt) {
}
