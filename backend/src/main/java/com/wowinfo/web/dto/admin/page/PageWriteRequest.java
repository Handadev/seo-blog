package com.wowinfo.web.dto.admin.page;

/**
 * 페이지 생성/수정 요청 (M20.3). {@code body} 는 서비스가 {@code HtmlSanitizer} 통과 후 저장(저장 XSS 차단).
 * slug 중복 시 409.
 *
 * @param slug      페이지 slug(필수, 중복 409) — 공개 라우트 {@code /p/{slug}}
 * @param title     제목(필수)
 * @param body      TipTap HTML(살균 대상, nullable → 빈 문자열)
 * @param sortOrder 정렬 순서(미지정 시 0)
 * @param published 공개 여부(미지정 시 true)
 */
public record PageWriteRequest(
        String slug,
        String title,
        String body,
        Integer sortOrder,
        Boolean published) {
}
