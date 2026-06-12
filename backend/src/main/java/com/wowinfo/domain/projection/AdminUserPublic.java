package com.wowinfo.domain.projection;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.enums.AdminRole;

import java.time.OffsetDateTime;

/**
 * AdminUser 공개 프로젝션 — 민감 필드 차단 경계 (data-model §4.2, X-10).
 * <p>
 * {@code passwordHash}·{@code otpSecret} 을 구조적으로 제외한다. 엔티티→응답 변환 시 반드시 이 타입을
 * 거치도록 해 민감 필드 노출을 컴파일 타임에 차단한다(M2/M6 응답 DTO 기반). 작성자명·바이오·아바타 등
 * 공개 가능 필드만 노출.
 */
public record AdminUserPublic(
        Long id,
        String username,
        AdminRole role,
        String displayName,
        String bio,
        String avatar,
        Boolean otpEnabled,
        Boolean isActive,
        OffsetDateTime createdAt,
        OffsetDateTime lastLoginAt) {

    /** 엔티티 → 공개 프로젝션. 민감 필드는 애초에 매핑하지 않는다. */
    public static AdminUserPublic from(AdminUser u) {
        return new AdminUserPublic(
                u.getId(),
                u.getUsername(),
                u.getRole(),
                u.getDisplayName(),
                u.getBio(),
                u.getAvatar(),
                u.getOtpEnabled(),
                u.getIsActive(),
                u.getCreatedAt(),
                u.getLastLoginAt());
    }
}
