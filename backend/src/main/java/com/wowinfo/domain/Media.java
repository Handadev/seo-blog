package com.wowinfo.domain;

import com.wowinfo.domain.jsonb.UrlMap;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

import java.time.OffsetDateTime;

/**
 * media — 영구 미디어 라이브러리 레코드 (M13, 결정 M13-D1).
 * <p>
 * 업로드(본문·커버/OG) 1경로 공통화로 기록한다. dedup 은 {@code (content_hash, format)} 복합 UNIQUE 로,
 * 같은 파일·같은 포맷 재업로드 시 기존 레코드를 반환한다(D1b). {@code variants} 는 사이즈명→URL JSONB 맵
 * ({@link UrlMap} 카리어). {@code original_filename} 은 표시·검색용 메타일 뿐 저장 경로엔 미반영(D8 — UUID
 * 샤딩 key 로 저장해 트래버설·충돌 차단). FK {@code uploaded_by → admin_user SET NULL}.
 */
@Table("media")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Media {

    @Id
    private Long id;

    /** 기본(base) 이미지 공개 URL(/uploads/...). */
    private String url;

    /**
     * 사이즈명 → URL 맵(thumb/body/large 또는 original). non-null 기본값 보장 — null 이면 컨버터가
     * 호출되지 않아 R2DBC 가 SQL NULL 을 보내 NOT NULL 위반이 된다(Category.subTags 패턴).
     */
    @Builder.Default
    private UrlMap variants = UrlMap.empty();

    /** 대체 텍스트(옵션). */
    private String alt;

    private Integer width;
    private Integer height;

    /** 해석된 저장 포맷(webp/avif/jpg/png/gif). */
    private String format;

    /** base 변환본 바이트 크기. */
    @Column("size_bytes")
    private Long sizeBytes;

    /** 원본 바이트 SHA-256 hex(dedup 키). */
    @Column("content_hash")
    private String contentHash;

    /** 표시·검색용 파일명(D8). */
    @Column("original_filename")
    private String originalFilename;

    /** body|cover|og — 업로드 출처 메타(nullable). */
    private String usage;

    /** uploaded_by — 컬럼명 자동 스네이크 변환. 업로더 삭제 시 SET NULL. */
    private Long uploadedBy;

    /** 사이트 공용 북마크(즐겨찾기, M17-D1). 북마크된 레코드는 orphan GC 에서 제외(M17-D2). */
    @Builder.Default
    private boolean bookmarked = false;

    /** 저장 시 DB default now() — 조회 시 채워진다. */
    private OffsetDateTime createdAt;
}
