package com.wowinfo.service.auth;

import com.wowinfo.security.AuthProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * OTP secret at-rest 암호화 (security-spec §3.2, X-10) — AES-256-GCM.
 * <p>
 * 키는 {@code app.otp.enc-key}(base64 32바이트) env. 미설정 시 dev 임시 키 생성 + 경고(재시작 시 기존 secret
 * 복호화 불가 — dev 한정). 저장 포맷: base64(IV(12B) ‖ ciphertext+tag). TOTP 는 원본이 필요해 해시 불가라
 * 가역 암호화한다.
 */
@Component
public class OtpCrypto {

    private static final Logger log = LoggerFactory.getLogger(OtpCrypto.class);
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private final SecretKeySpec key;
    private final SecureRandom random = new SecureRandom();

    public OtpCrypto(AuthProperties props, Environment environment) {
        String encKey = props.otp().encKey();
        if (encKey == null || encKey.isBlank()) {
            // fail-fast (H3, PreviewTokenService 패턴 정합) — prod 에서 키 미설정 시 임시 키로 기동하면
            // 재시작마다 기존 otp_secret 복호화가 AEADBadTagException 으로 실패해 관리자 전원 2FA 락아웃된다.
            if (!isNonProd(environment)) {
                throw new IllegalStateException(
                        "app.otp.enc-key 미설정 — 임시 키로 기동하면 기존 otp_secret 복호화가 실패해 2FA 락아웃된다. "
                                + "prod 에서는 base64 32바이트(AES-256) 키를 env(OTP_ENC_KEY)로 주입하라.");
            }
            log.warn("OTP 암호화 키 미설정(app.otp.enc-key) — local/test 임시 AES-256 키를 생성한다. "
                    + "운영에서는 반드시 base64 32바이트 키를 env 로 주입하라(재시작 시 기존 otp_secret 복호화 불가).");
            this.key = generateEphemeral();
        } else {
            byte[] raw = Base64.getDecoder().decode(encKey);
            if (raw.length != 32) {
                throw new IllegalStateException("app.otp.enc-key 는 base64 32바이트(AES-256)여야 한다. 실제: " + raw.length);
            }
            this.key = new SecretKeySpec(raw, "AES");
        }
    }

    /** 평문 base32 secret → base64(IV ‖ ct). */
    public String encrypt(String plaintext) {
        try {
            byte[] iv = new byte[IV_BYTES];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] ct = cipher.doFinal(plaintext.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            byte[] out = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(ct, 0, out, iv.length, ct.length);
            return Base64.getEncoder().encodeToString(out);
        } catch (Exception e) {
            throw new IllegalStateException("OTP secret 암호화 실패", e);
        }
    }

    /** base64(IV ‖ ct) → 평문 base32 secret. */
    public String decrypt(String stored) {
        try {
            byte[] all = Base64.getDecoder().decode(stored);
            byte[] iv = new byte[IV_BYTES];
            System.arraycopy(all, 0, iv, 0, IV_BYTES);
            byte[] ct = new byte[all.length - IV_BYTES];
            System.arraycopy(all, IV_BYTES, ct, 0, ct.length);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(ct), java.nio.charset.StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("OTP secret 복호화 실패", e);
        }
    }

    /** 비운영(local·test) 프로파일 여부 — PreviewTokenService/JwtKeyProvider 와 동일 판정. */
    private static boolean isNonProd(Environment environment) {
        for (String p : environment.getActiveProfiles()) {
            if (p.equals("local") || p.equals("test")) {
                return true;
            }
        }
        return false;
    }

    private static SecretKeySpec generateEphemeral() {
        try {
            KeyGenerator gen = KeyGenerator.getInstance("AES");
            gen.init(256);
            return new SecretKeySpec(gen.generateKey().getEncoded(), "AES");
        } catch (Exception e) {
            throw new IllegalStateException("AES 키 생성 실패", e);
        }
    }
}
