package com.wowinfo.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

import java.time.OffsetDateTime;

/**
 * admin_refresh_token — Refresh 토큰 (서버측 무효화/회전) (data-model §4.7).
 * 원문(raw) 토큰은 저장 금지 — SHA-256 등 단방향 해시만 저장(노출 금지).
 */
@Table("admin_refresh_token")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminRefreshToken {

    @Id
    private Long id;

    @Column("admin_user_id")
    private Long adminUserId;

    /** SHA-256 단방향 해시. 노출 금지. */
    @JsonIgnore
    @Column("token_hash")
    private String tokenHash;

    @Column("issued_at")
    private OffsetDateTime issuedAt;

    @Column("expires_at")
    private OffsetDateTime expiresAt;

    @Column("revoked_at")
    private OffsetDateTime revokedAt;

    /** 회전 시 후속 토큰 id(self FK, SET NULL). */
    @Column("replaced_by")
    private Long replacedBy;
}
