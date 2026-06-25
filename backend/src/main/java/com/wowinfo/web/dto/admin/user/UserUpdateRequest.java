package com.wowinfo.web.dto.admin.user;

import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * 계정 수정 요청 (api-spec §5.3) — {@code PUT /api/admin/users/{id}} 부분 갱신.
 * <p>
 * 모든 필드 선택적(null 이면 기존값 유지). {@code isActive} 토글로 삭제 대신 비활성화(X-1) — false 면
 * 다음 로그인 거부(M6 AuthService 가 is_active 확인). {@code password} 제공 시에만 BCrypt 재해싱. 잘못된
 * {@code role} 문자열은 서비스에서 422 로 변환한다.
 *
 * @param role        {@code SUPER_ADMIN|EDITOR} (선택)
 * @param displayName 작성자 표시명 (선택)
 * @param bio         소개 (선택)
 * @param avatar      아바타 URL (선택)
 * @param password    새 비밀번호 (선택 — 제공 시 8자 이상, 재해싱)
 * @param isActive    활성/비활성 토글 (선택, X-1)
 * @param penNames    작성자 필명 목록 (선택, M25 — null 이면 기존값 유지, 최대 20개·각 ≤60자)
 */
public record UserUpdateRequest(
        String role,
        @Size(max = 60, message = "60자 이하여야 합니다.") String displayName,
        String bio,
        String avatar,
        @Size(min = 8, message = "8자 이상이어야 합니다.") String password,
        Boolean isActive,
        List<String> penNames) {
}
