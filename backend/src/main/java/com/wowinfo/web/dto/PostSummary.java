package com.wowinfo.web.dto;

import com.wowinfo.domain.enums.PostType;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * 목록 카드용 글 요약 (api-spec §2.1) — 목록·피드·그리드·검색·랭킹·관련기사 공통.
 * <p>
 * 본문(body)·SEO 필드는 포함하지 않는다(목록 경량화).
 *
 * @param viewCount     영속분 스냅샷. 표시값 버퍼 가산(7.4)은 M5 — 현재는 영속분만.
 * @param overallScore  {@code type=REVIEW} 일 때만 채워짐(별점 표시), 그 외 null.
 */
public record PostSummary(
        Long id,
        String slug,
        PostType type,
        String title,
        String dek,
        CategoryDto category,
        String coverImage,
        String coverImageAlt,
        Integer coverFocusX,
        Integer coverFocusY,
        Integer readMinutes,
        Long viewCount,
        OffsetDateTime publishedAt,
        BigDecimal overallScore) {
}
