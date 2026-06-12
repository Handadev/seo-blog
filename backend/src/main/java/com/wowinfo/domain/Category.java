package com.wowinfo.domain;

import com.wowinfo.domain.jsonb.StringList;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

/**
 * category — 카테고리 (data-model §4.1).
 * post.category_id → category(RESTRICT). color 는 테마 catColors 단일 소스(X-2).
 */
@Table("category")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Category {

    @Id
    private Long id;

    private String slug;
    private String name;

    /** oklch 문자열(예: oklch(0.62 0.15 250)). */
    private String color;

    @Column("sort_order")
    private Integer sortOrder;

    /** 카테고리 히어로 설명문(X-22). 미입력 시 프론트 기본문 폴백. */
    private String description;

    /**
     * 서브탭 큐레이션 태그 slug 배열(X-23, §6.8).
     * <p>
     * non-null 기본값 보장 — null 이면 컨버터가 호출되지 않아 R2DBC 가 SQL NULL 을 보내
     * NOT NULL 위반이 된다(DDL DEFAULT '[]' 는 컬럼 생략 시에만 적용). 빈 carrier 로 기본화.
     */
    @Column("sub_tags")
    @Builder.Default
    private StringList subTags = StringList.empty();
}
