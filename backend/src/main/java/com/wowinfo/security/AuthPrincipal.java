package com.wowinfo.security;

import com.wowinfo.domain.enums.AdminRole;

/**
 * 인증된 관리자 주체 — Access 토큰 검증 후 {@code SecurityContext} 에 담기는 값.
 * 타 도메인 컨트롤러는 {@link com.wowinfo.service.auth.CurrentAdmin} 헬퍼로 이 값을 얻는다.
 */
public record AuthPrincipal(Long adminUserId, String username, AdminRole role) {
}
