package com.wowinfo.domain;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

import java.time.OffsetDateTime;

/**
 * page — 일반 페이지(에디터 작성 본문, M20.3). 공개 라우트 {@code /p/{slug}}.
 * <p>
 * {@code body} 는 TipTap HTML — 저장/수정 시 {@code HtmlSanitizer} 를 통과한 결과만 저장한다(저장 XSS 차단).
 * {@code published=false} 면 공개 GET 에서 404. 법적 페이지(개인정보/이용약관)는 이 모델 밖(코드 유지).
 */
@Table("page")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Page {

    @Id
    private Long id;

    private String slug;
    private String title;

    /** 살균된 본문 HTML. */
    @Builder.Default
    private String body = "";

    @Column("sort_order")
    private Integer sortOrder;

    @Builder.Default
    private boolean published = true;

    /**
     * 시스템 페이지 마커(M21.2) — true 면 삭제 금지(409)·slug/system 변경 금지(PUT 시 무시).
     * 본문·title·published 는 수정 허용. 시드된 about/terms/privacy/contact/affiliate 가 system=true.
     */
    @Builder.Default
    private boolean system = false;

    /** 저장 시 DB default now() — 조회 시 채워진다. */
    @Column("created_at")
    private OffsetDateTime createdAt;

    /** 수정 시 서비스가 명시 갱신(now()). */
    @Column("updated_at")
    private OffsetDateTime updatedAt;
}
