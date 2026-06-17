package com.wowinfo.domain;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

/**
 * footer_link — 푸터 링크(M20.3). {@code pageSlug}(내부 {@code /p/{slug}}) 또는 {@code externalHref} 중
 * 정확히 하나를 가진다(앱 레벨 검증). 부모 그룹 삭제 시 함께 삭제(DB CASCADE).
 */
@Table("footer_link")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FooterLink {

    @Id
    private Long id;

    @Column("group_id")
    private Long groupId;

    private String label;

    /** 내부 페이지 slug — 공개 href 는 {@code /p/{pageSlug}}. externalHref 와 배타. */
    @Column("page_slug")
    private String pageSlug;

    /** 외부 절대 URL — pageSlug 와 배타. */
    @Column("external_href")
    private String externalHref;

    @Column("sort_order")
    private Integer sortOrder;
}
