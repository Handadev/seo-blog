package com.wowinfo.web.dto.admin.footer;

/**
 * 푸터 그룹 생성/수정 요청 (M20.3).
 *
 * @param title     대분류 제목(필수)
 * @param sortOrder 정렬 순서(미지정 시 0)
 */
public record FooterGroupWriteRequest(String title, Integer sortOrder) {
}
