package com.wowinfo.web.dto;

import com.wowinfo.domain.enums.PostLayout;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * 글 상세 (api-spec §2.2) — {@code GET /api/posts/{slug}} 응답. type 으로 렌더 분기.
 * <p>
 * 공개 응답은 PUBLISHED 만(프리뷰 예외). {@code review} 는 {@code type=REVIEW} 일 때만 채워지고,
 * 아니면 null. {@code robotsIndex} 는 DRAFT/프리뷰에서 false 강제(서비스 책임).
 * {@code authorName}(M19.8)은 글별 작성자명 override(없으면 null) — 공개 {@code author} 객체
 * (displayName/bio/avatar)는 그대로 유지하고, 표시 우선순위는 소비처(프론트)가 결정한다.
 *
 * @param viewCount 영속분 스냅샷 — 상세는 조회수 제외 캐시(7.5), 위젯이 별도 fetch.
 */
public record PostDetail(
        Long id,
        String slug,
        PostType type,
        PostStatus status,
        PostLayout layout,
        String title,
        String dek,
        String body,
        String coverImage,
        String coverImageAlt,
        Integer coverFocusX,
        Integer coverFocusY,
        CategoryDto category,
        List<TagDto> tags,
        AuthorPublicDto author,
        String authorName,
        Integer readMinutes,
        Long viewCount,
        OffsetDateTime publishedAt,
        OffsetDateTime updatedAt,
        String metaTitle,
        String metaDescription,
        String ogImage,
        String canonicalUrl,
        Boolean robotsIndex,
        ReviewDetailDto review) {
}
