package com.wowinfo.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

/**
 * JWT 서명용 RSA 키 제공자 (security-spec §3.3 — RS256 비대칭).
 * <p>
 * 운영: {@code app.jwt.private-key}/{@code public-key} 에 PEM(PKCS#8 private, X.509/SubjectPublicKeyInfo public)
 * 을 env 로 주입한다. dev: 키가 비어 있으면 부팅 시 임시 RSA-2048 키쌍을 생성하고 경고 로그를 남긴다(재시작 시
 * 기존 토큰 무효 — dev 한정). 개인키는 백엔드 시크릿, 공개키만 Edge(미들웨어)에 노출(§8).
 */
@Component
public class JwtKeyProvider {

    private static final Logger log = LoggerFactory.getLogger(JwtKeyProvider.class);

    private final RSAPrivateKey privateKey;
    private final RSAPublicKey publicKey;

    public JwtKeyProvider(AuthProperties props) {
        AuthProperties.Jwt jwt = props.jwt();
        String priv = jwt.privateKey();
        String pub = jwt.publicKey();

        if (isBlank(priv) || isBlank(pub)) {
            log.warn("JWT 키 미설정(app.jwt.private-key/public-key) — dev 임시 RSA-2048 키쌍을 생성한다. "
                    + "운영에서는 반드시 env 로 키를 주입하라(재시작 시 기존 토큰 전부 무효).");
            KeyPair pair = generateEphemeral();
            this.privateKey = (RSAPrivateKey) pair.getPrivate();
            this.publicKey = (RSAPublicKey) pair.getPublic();
        } else {
            this.privateKey = parsePrivate(priv);
            this.publicKey = parsePublic(pub);
        }
    }

    public RSAPrivateKey privateKey() {
        return privateKey;
    }

    public RSAPublicKey publicKey() {
        return publicKey;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static KeyPair generateEphemeral() {
        try {
            KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
            gen.initialize(2048);
            return gen.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException("RSA 키쌍 생성 실패", e);
        }
    }

    private static RSAPrivateKey parsePrivate(String pem) {
        try {
            byte[] der = Base64.getDecoder().decode(stripPem(pem));
            return (RSAPrivateKey) KeyFactory.getInstance("RSA")
                    .generatePrivate(new PKCS8EncodedKeySpec(der));
        } catch (Exception e) {
            throw new IllegalStateException("JWT private key(PEM, PKCS#8) 파싱 실패", e);
        }
    }

    private static RSAPublicKey parsePublic(String pem) {
        try {
            byte[] der = Base64.getDecoder().decode(stripPem(pem));
            return (RSAPublicKey) KeyFactory.getInstance("RSA")
                    .generatePublic(new X509EncodedKeySpec(der));
        } catch (Exception e) {
            throw new IllegalStateException("JWT public key(PEM, X.509) 파싱 실패", e);
        }
    }

    /** PEM 헤더/푸터·공백·줄바꿈 제거 → base64 본문만. */
    private static String stripPem(String pem) {
        return pem.replaceAll("-----BEGIN [^-]+-----", "")
                .replaceAll("-----END [^-]+-----", "")
                .replaceAll("\\s", "");
    }
}
