package com.wowinfo.service.auth;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.security.AuthPrincipal;
import com.wowinfo.security.AuthProperties;
import com.wowinfo.security.JwtKeyProvider;
import com.wowinfo.security.TokenType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.text.ParseException;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;

/**
 * JWT 발급·검증 (T6.1, security-spec §3.3). RS256 비대칭 서명.
 * <p>
 * 세 종류의 토큰을 다룬다 — Access(typ=ACCESS, sub=adminUserId, username·role), Refresh(typ=REFRESH, jti),
 * otp_pending(typ=OTP_PENDING, 1차↔2차 연결, setupRequired 플래그). {@code typ} 클레임으로 타입 혼용을
 * 거부한다(access 토큰을 refresh 로 쓰는 것 등 차단). 검증은 서명·만료·typ 일치를 모두 확인.
 */
@Service
public class TokenService {

    private static final Logger log = LoggerFactory.getLogger(TokenService.class);

    private static final String CLAIM_TYP = "typ";
    private static final String CLAIM_USERNAME = "username";
    private static final String CLAIM_ROLE = "role";
    private static final String CLAIM_SETUP_REQUIRED = "setupRequired";

    private final JwtKeyProvider keys;
    private final AuthProperties.Jwt jwtProps;

    /** 소각된 otp_pending jti → 만료 epoch ms. 성공 후 재사용 차단(1회성). 게으른 만료 정리. */
    private final java.util.concurrent.ConcurrentHashMap<String, Long> burnedOtpPending =
            new java.util.concurrent.ConcurrentHashMap<>();

    public TokenService(JwtKeyProvider keys, AuthProperties props) {
        this.keys = keys;
        this.jwtProps = props.jwt();
    }

    // ── 발급 ──────────────────────────────────────────────────────────────

    /** Access — sub=adminUserId, username·role 클레임. 권한 판단의 근거는 매 요청 백엔드(§4). */
    public String issueAccess(AdminUser user) {
        Instant now = Instant.now();
        JWTClaimsSet claims = baseClaims(user.getId(), now, jwtProps.accessTtl())
                .claim(CLAIM_TYP, TokenType.ACCESS.name())
                .claim(CLAIM_USERNAME, user.getUsername())
                .claim(CLAIM_ROLE, user.getRole().name())
                .build();
        return sign(claims);
    }

    /**
     * Refresh — sub=adminUserId, jti(랜덤). 반환된 jti 가 원문 토큰이며, 서버는 그 SHA-256 해시만 저장한다.
     * 회전·재사용 탐지는 {@link AuthService} 가 jti 해시로 수행.
     */
    public String issueRefresh(AdminUser user) {
        Instant now = Instant.now();
        JWTClaimsSet claims = baseClaims(user.getId(), now, jwtProps.refreshTtl())
                .claim(CLAIM_TYP, TokenType.REFRESH.name())
                .jwtID(UUID.randomUUID().toString())
                .build();
        return sign(claims);
    }

    /**
     * otp_pending — 1차 인증 통과 후 2차(OTP) 까지 연결하는 단기 토큰. setupRequired 로 미등록 분기 전달.
     * jti 를 부여해 검증 성공 시 서버측에서 1회성으로 소각(burn)할 수 있게 한다({@link #burnOtpPending}).
     */
    public String issueOtpPending(AdminUser user, boolean setupRequired) {
        Instant now = Instant.now();
        JWTClaimsSet claims = baseClaims(user.getId(), now, jwtProps.otpPendingTtl())
                .claim(CLAIM_TYP, TokenType.OTP_PENDING.name())
                .claim(CLAIM_SETUP_REQUIRED, setupRequired)
                .jwtID(UUID.randomUUID().toString())
                .build();
        return sign(claims);
    }

    // ── 검증/파싱 ─────────────────────────────────────────────────────────

    /** Access 토큰 → 주체(adminUserId·username·role). 서명·만료·typ 불일치 시 empty. */
    public Optional<AuthPrincipal> parseAccess(String token) {
        return parse(token, TokenType.ACCESS).map(c -> {
            try {
                return new AuthPrincipal(
                        Long.valueOf(c.getSubject()),
                        c.getStringClaim(CLAIM_USERNAME),
                        AdminRole.valueOf(c.getStringClaim(CLAIM_ROLE)));
            } catch (Exception e) {
                return null;
            }
        });
    }

    /**
     * otp_pending 토큰 → 검증된 클레임(adminUserId·jti·setupRequired). 서명·iss·만료·typ 불일치 시 empty.
     * 이미 소각(burn)된 jti 면 empty(성공 후 동일 토큰 재사용 차단 — 무차별 증폭 완화).
     */
    public Optional<OtpPending> parseOtpPending(String token) {
        return parse(token, TokenType.OTP_PENDING).map(c -> {
            try {
                String jti = c.getJWTID();
                if (jti == null || burnedOtpPending.containsKey(jti)) {
                    return null;
                }
                Boolean setup = c.getBooleanClaim(CLAIM_SETUP_REQUIRED);
                return new OtpPending(Long.valueOf(c.getSubject()), jti, Boolean.TRUE.equals(setup));
            } catch (Exception e) {
                return null;
            }
        });
    }

    /**
     * otp_pending 토큰을 1회성으로 소각 — OTP 검증 성공(세션 발급) 직후 호출. 이후 같은 토큰으로의 추가 호출은
     * {@link #parseOtpPending} 가 empty 를 반환한다. 만료 시각까지만 기록을 보관하면 충분하나, otp_pending 수명이
     * 짧아(~5분) 메모리 증가는 무시 수준 — 단순 만료 정리(LAZY)로 둔다(단일 인스턴스 전제, X-9).
     */
    public void burnOtpPending(String jti) {
        if (jti != null) {
            long expiry = System.currentTimeMillis() + jwtProps.otpPendingTtl().toMillis();
            burnedOtpPending.put(jti, expiry);
            // 게으른 정리 — 만료된 항목 제거(맵이 무한정 커지지 않도록).
            long nowMs = System.currentTimeMillis();
            burnedOtpPending.values().removeIf(exp -> exp < nowMs);
        }
    }

    /** Refresh 토큰 → 검증된 jti. 서명·만료·typ 불일치 시 empty. jti 의 해시로 DB 조회. */
    public Optional<RefreshClaims> parseRefresh(String token) {
        return parse(token, TokenType.REFRESH).map(c -> {
            String jti = c.getJWTID();
            Long sub;
            try {
                sub = Long.valueOf(c.getSubject());
            } catch (Exception e) {
                return null;
            }
            return (jti == null) ? null : new RefreshClaims(sub, jti);
        });
    }

    public record OtpPending(Long adminUserId, String jti, boolean setupRequired) {
    }

    public record RefreshClaims(Long adminUserId, String jti) {
    }

    // ── 내부 ──────────────────────────────────────────────────────────────

    private JWTClaimsSet.Builder baseClaims(Long sub, Instant now, Duration ttl) {
        return new JWTClaimsSet.Builder()
                .issuer(jwtProps.issuer())
                .subject(String.valueOf(sub))
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plus(ttl)));
    }

    private String sign(JWTClaimsSet claims) {
        try {
            SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims);
            jwt.sign(new RSASSASigner(keys.privateKey()));
            return jwt.serialize();
        } catch (JOSEException e) {
            throw new IllegalStateException("JWT 서명 실패", e);
        }
    }

    /** 서명 검증 + issuer 검증 + 만료 확인 + typ 일치. 모든 실패는 empty(원인 비노출 — 열거/오라클 방지). */
    private Optional<JWTClaimsSet> parse(String token, TokenType expected) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            SignedJWT jwt = SignedJWT.parse(token);
            if (!jwt.verify(new RSASSAVerifier(keys.publicKey()))) {
                return Optional.empty();
            }
            JWTClaimsSet claims = jwt.getJWTClaimsSet();
            // issuer 검증 — 발급 시 넣은 iss 와 일치해야 한다(타 발급자/잘못된 키 도메인의 토큰 거부).
            if (!jwtProps.issuer().equals(claims.getIssuer())) {
                return Optional.empty();
            }
            Date exp = claims.getExpirationTime();
            if (exp == null || exp.toInstant().isBefore(Instant.now())) {
                return Optional.empty();
            }
            String typ = claims.getStringClaim(CLAIM_TYP);
            if (!expected.name().equals(typ)) {
                // 토큰 타입 혼용(예: access 를 refresh 자리에) — 거부.
                return Optional.empty();
            }
            return Optional.of(claims);
        } catch (ParseException | JOSEException e) {
            return Optional.empty();
        }
    }
}
