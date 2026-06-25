package com.wowinfo.domain.projection;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.jsonb.PenNames;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * AdminUser 공개 프로젝션 — 민감 필드 차단 경계 (data-model §4.2, X-10).
 * <p>
 * {@code passwordHash}·{@code otpSecret} 을 구조적으로 제외한다. 엔티티→응답 변환 시 반드시 이 타입을
 * 거치도록 해 민감 필드 노출을 컴파일 타임에 차단한다(M2/M6 응답 DTO 기반). 작성자명·바이오·아바타 등
 * 공개 가능 필드만 노출.
 * <p>
 * M25: {@code penNames} 는 {@link PenNames} 카리어의 내부 리스트를 평탄화해 {@code List<String>} 으로
 * 직접 노출한다(JSON: {@code "penNames": ["필명1", ...]}).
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
        OffsetDateTime lastLoginAt,
        List<String> penNames) {

    /** 엔티티 → 공개 프로젝션. 민감 필드는 애초에 매핑하지 않는다. */
    public static AdminUserPublic from(AdminUser u) {
        PenNames pn = u.getPenNames();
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
                u.getLastLoginAt(),
                pn != null ? pn.value() : List.of());
    }
}
