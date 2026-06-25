package com.wowinfo.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.jsonb.PenNames;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

import java.time.OffsetDateTime;

/**
 * admin_user — 관리자 계정 (= 작성자) (data-model §4.2).
 * <p>
 * 보안: {@code passwordHash}·{@code otpSecret} 은 응답 DTO 에 절대 노출 금지(§4.2, X-10).
 * 1차 방어로 {@link JsonIgnore} 를 걸지만, 정식 차단은 별도 공개 프로젝션
 * {@link com.wowinfo.domain.projection.AdminUserPublic} 을 통해 명시적 매핑으로 한다(M2/M6).
 * role 은 DB(VARCHAR+CHECK)에선 String, 도메인에선 {@link AdminRole} 로 변환.
 */
@Table("admin_user")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminUser {

    @Id
    private Long id;

    private String username;

    /** BCrypt 해시(~60자). 노출 금지. */
    @JsonIgnore
    @Column("password_hash")
    private String passwordHash;

    private AdminRole role;

    @Column("display_name")
    private String displayName;

    private String bio;
    private String avatar;

    /** TOTP base32 시크릿(at-rest 암호화, X-10). 노출 금지. */
    @JsonIgnore
    @Column("otp_secret")
    private String otpSecret;

    @Column("otp_enabled")
    private Boolean otpEnabled;

    /** 계정 활성 여부. 삭제 대신 비활성화(X-1). false 면 로그인 거부. */
    @Column("is_active")
    private Boolean isActive;

    @Column("failed_attempts")
    private Integer failedAttempts;

    @Column("locked_until")
    private OffsetDateTime lockedUntil;

    @Column("last_failed_at")
    private OffsetDateTime lastFailedAt;

    @Column("created_at")
    private OffsetDateTime createdAt;

    @Column("last_login_at")
    private OffsetDateTime lastLoginAt;

    /**
     * 작성자 필명 목록 (M25). JSONB 배열, NOT NULL DEFAULT '[]'.
     * null 방어: 빌더·save 전 항상 {@link PenNames#empty()} 로 초기화한다.
     */
    @Column("pen_names")
    private PenNames penNames;
}
