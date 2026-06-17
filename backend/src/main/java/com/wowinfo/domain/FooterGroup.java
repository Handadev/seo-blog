package com.wowinfo.domain;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

/** footer_group — 푸터 대분류(컬럼 제목, M20.3). {@link FooterLink} 의 부모. */
@Table("footer_group")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FooterGroup {

    @Id
    private Long id;

    private String title;

    @Column("sort_order")
    private Integer sortOrder;
}
