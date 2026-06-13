package com.wowinfo.web.dto;

/**
 * 작성자 공개 프로필 (api-spec §2.2.1).
 * <p>
 * {@code admin_user} 에서 민감 필드(password_hash·otp_secret)·운영 필드를 제외한 글 표시용 최소 집합.
 */
public record AuthorPublicDto(Long id, String displayName, String bio, String avatar) {
}
