package com.wowinfo.domain;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

import java.time.OffsetDateTime;

/** post_redirect — slug 변경 301 매핑 (data-model §4.6). old_slug → 현재 글. */
@Table("post_redirect")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PostRedirect {

    @Id
    private Long id;

    @Column("old_slug")
    private String oldSlug;

    @Column("post_id")
    private Long postId;

    @Column("created_at")
    private OffsetDateTime createdAt;
}
