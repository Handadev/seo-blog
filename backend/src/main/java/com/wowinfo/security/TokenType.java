package com.wowinfo.security;

/** JWT {@code typ} 클레임 값 — 토큰 타입 혼용 거부용(access 로 refresh 불가 등, security-spec §3.3). */
public enum TokenType {
    ACCESS,
    REFRESH,
    OTP_PENDING
}
