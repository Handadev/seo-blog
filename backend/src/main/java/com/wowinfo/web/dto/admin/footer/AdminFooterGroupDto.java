package com.wowinfo.web.dto.admin.footer;

/** 관리자 푸터 그룹 응답 (M20.3). 링크는 별도 엔드포인트로 관리한다. */
public record AdminFooterGroupDto(Long id, String title, Integer sortOrder) {
}
