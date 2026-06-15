package com.wowinfo.web.dto.media;

import java.time.OffsetDateTime;
import java.util.Map;

/**
 * 미디어 라이브러리 항목 (M13, GET /api/admin/media item).
 * <p>
 * ref-count("사용 중" 판정)는 여기 포함하지 않는다 — 프론트가 본문 url 매칭으로 판정한다(D5 주의).
 *
 * @param id        media id
 * @param url       기본(base) 이미지 URL
 * @param variants  사이즈명→URL 맵
 * @param alt       대체 텍스트(없으면 null)
 * @param width     base 너비(px)
 * @param height    base 높이(px)
 * @param format    저장 포맷(webp/avif/...)
 * @param sizeBytes base 바이트 크기
 * @param filename   표시·검색용 파일명(없으면 null)
 * @param bookmarked 사이트 공용 북마크 여부(M17-D1)
 * @param createdAt  업로드 시각
 */
public record MediaItem(
        Long id,
        String url,
        Map<String, String> variants,
        String alt,
        Integer width,
        Integer height,
        String format,
        Long sizeBytes,
        String filename,
        boolean bookmarked,
        OffsetDateTime createdAt
) {
}
