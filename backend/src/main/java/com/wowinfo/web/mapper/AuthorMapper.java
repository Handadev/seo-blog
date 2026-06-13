package com.wowinfo.web.mapper;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.web.dto.AuthorPublicDto;

/**
 * AdminUser → {@link AuthorPublicDto} 매핑 (api-spec §2.2.1).
 * <p>
 * 민감 필드(password_hash·otp_secret)·운영 필드는 명시적으로 옮기지 않는다 — 글 표시용 4개 필드만.
 */
public final class AuthorMapper {

    private AuthorMapper() {
    }

    public static AuthorPublicDto toPublic(AdminUser u) {
        if (u == null) {
            return null;
        }
        return new AuthorPublicDto(u.getId(), u.getDisplayName(), u.getBio(), u.getAvatar());
    }
}
