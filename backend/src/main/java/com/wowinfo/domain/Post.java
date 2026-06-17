package com.wowinfo.domain;

import com.wowinfo.domain.enums.PostLayout;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

import java.time.OffsetDateTime;

/**
 * post — 글 (기사 + 리뷰 통합) (data-model §4.3).
 * type 으로 ARTICLE/REVIEW 분기. enum 컬럼(type/status/layout)은 DB VARCHAR+CHECK.
 * updated_at 은 앱 레벨에서 저장 직전 now() 세팅(부록 C.2 (a)안) — PostRepositoryCustom 참조.
 */
@Table("post")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Post {

    @Id
    private Long id;

    private String slug;
    private PostType type;

    @Column("category_id")
    private Long categoryId;

    private PostStatus status;
    private PostLayout layout;

    private String title;
    private String dek;

    /** TipTap HTML(저장 전 살균, §10.1). */
    private String body;

    @Column("cover_image")
    private String coverImage;

    @Column("cover_image_alt")
    private String coverImageAlt;

    /** 커버 포커스 지점 X(%) 0~100, NULL=중앙(50, M21.3). 공개 렌더 object-position 적용. */
    @Column("cover_focus_x")
    private Integer coverFocusX;

    /** 커버 포커스 지점 Y(%) 0~100, NULL=중앙(50, M21.3). */
    @Column("cover_focus_y")
    private Integer coverFocusY;

    @Column("author_id")
    private Long authorId;

    /** 글별 작성자명 override(M19.8) — NULL 이면 author_id 의 displayName 노출. 일반 텍스트(≤60). */
    @Column("author_name")
    private String authorName;

    @Column("read_minutes")
    private Integer readMinutes;

    @Column("view_count")
    private Long viewCount;

    /** 미래값 = 예약 발행(D-6). */
    @Column("published_at")
    private OffsetDateTime publishedAt;

    @Column("created_at")
    private OffsetDateTime createdAt;

    @Column("updated_at")
    private OffsetDateTime updatedAt;

    @Column("meta_title")
    private String metaTitle;

    @Column("meta_description")
    private String metaDescription;

    @Column("og_image")
    private String ogImage;

    @Column("canonical_url")
    private String canonicalUrl;

    @Column("robots_index")
    private Boolean robotsIndex;
}
