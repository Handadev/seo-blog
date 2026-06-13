package com.wowinfo.web.dto.admin.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 계정 생성 요청 (api-spec §5.3) — {@code POST /api/admin/users}.
 * <p>
 * {@code username}·{@code password}·{@code displayName} 필수. {@code role} 미지정 시 서비스에서 EDITOR 기본.
 * {@code password} 는 BCrypt 해싱(기존 {@code PasswordEncoder} 빈)되어 저장되며 응답엔 절대 노출되지 않는다.
 * 잘못된 {@code role} 문자열은 서비스에서 422 로 변환한다(GlobalExceptionHandler 의 @Valid 경로와 분리).
 *
 * @param username    로그인 ID (필수, 고유 — 중복 시 409 CONFLICT)
 * @param password    초기 비밀번호 (필수, 8자 이상)
 * @param role        {@code SUPER_ADMIN|EDITOR} (미지정 시 EDITOR)
 * @param displayName 작성자 표시명 (필수)
 * @param bio         소개 (선택)
 * @param avatar      아바타 URL (선택)
 */
public record UserCreateRequest(
        @NotBlank(message = "필수 항목입니다.")
        @Size(max = 50, message = "50자 이하여야 합니다.") String username,
        @NotBlank(message = "필수 항목입니다.")
        @Size(min = 8, message = "8자 이상이어야 합니다.") String password,
        String role,
        @NotBlank(message = "필수 항목입니다.")
        @Size(max = 60, message = "60자 이하여야 합니다.") String displayName,
        String bio,
        String avatar) {
}
