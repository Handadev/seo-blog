package com.wowinfo.web.dto.admin.post;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * 글 작성/수정 요청 (api-spec §5.1.1·§5.1.2) — POST/PUT 공통 전체 스키마.
 * <p>
 * 검증·기본값(status 기본 DRAFT, layout 기본 STANDARD, robotsIndex 기본 true, body 기본 "")은
 * 서비스 계층(AdminPostService)에서 처리한다. enum 류는 문자열로 받아 서비스에서 파싱(잘못된 값 → 422).
 * {@code tagIds}/{@code tagNames} 는 둘 중 하나 선택(둘 다 오면 tagIds 우선), 이름은 즉석 생성.
 *
 * @param type          {@code ARTICLE|REVIEW} (필수)
 * @param slug          미지정 시 title 기반 자동생성 + 중복 {@code -2} suffix
 * @param categoryId    필수
 * @param status        {@code DRAFT|PUBLISHED} (기본 DRAFT)
 * @param layout        {@code STANDARD|SINGLE} (기본 STANDARD)
 * @param title         필수
 * @param body          HTML — 저장 전 살균(§10.1)
 * @param coverFocusX   커버 포커스 X(%) 0~100, nullable(NULL=중앙, M21.3) — 범위밖 422
 * @param coverFocusY   커버 포커스 Y(%) 0~100, nullable(NULL=중앙, M21.3) — 범위밖 422
 * @param publishedAt   ISO — 미래값=예약(status=DRAFT 유지, D-6)
 * @param robotsIndex   기본 true — DRAFT 는 강제 noindex
 * @param authorName    글별 작성자명 override(M19.8) — nullable, trim 후 빈문자→null, ≤60(텍스트)
 * @param review        {@code type=REVIEW} 필수(누락 시 422)
 */
public record PostWriteRequest(
        String type,
        String slug,
        Long categoryId,
        String status,
        String layout,
        String title,
        String dek,
        String body,
        String coverImage,
        String coverImageAlt,
        Integer coverFocusX,
        Integer coverFocusY,
        List<Long> tagIds,
        List<String> tagNames,
        OffsetDateTime publishedAt,
        String metaTitle,
        String metaDescription,
        String ogImage,
        String canonicalUrl,
        Boolean robotsIndex,
        String authorName,
        ReviewInput review) {
}
