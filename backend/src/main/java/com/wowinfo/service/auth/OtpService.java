package com.wowinfo.service.auth;

import com.wowinfo.security.AuthProperties;
import dev.samstevens.totp.code.CodeGenerator;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.code.HashingAlgorithm;
import dev.samstevens.totp.exceptions.CodeGenerationException;
import dev.samstevens.totp.secret.DefaultSecretGenerator;
import dev.samstevens.totp.secret.SecretGenerator;
import dev.samstevens.totp.time.SystemTimeProvider;
import dev.samstevens.totp.time.TimeProvider;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * TOTP(RFC 6238) 생성·검증 (T6.3, security-spec §3.2). SHA1/6자리/30초, 시간 윈도우 ±1 스텝.
 * <p>
 * 라이브러리 dev.samstevens.totp 사용. provisioning URI 와 secret 문자열 대안을 함께 제공한다(QR 스캔 불가 대비).
 * <b>리플레이 방지</b>: 검증에 성공한 (계정, 타임스텝) 을 메모리에 기록해 동일 스텝 코드 재사용을 거부한다(단일
 * 인스턴스 전제, X-9 와 동일 정책). secret 자체는 호출자가 {@link OtpCrypto} 로 복호화해 전달한다.
 */
@Service
public class OtpService {

    private static final int DIGITS = 6;
    private static final int PERIOD_SECONDS = 30;
    /** 허용 시간 윈도우: 현재 ±1 스텝(시계 오차 흡수, 윈도우 최소화 — §3.2). */
    private static final int ALLOWED_STEPS = 1;
    private static final HashingAlgorithm ALGORITHM = HashingAlgorithm.SHA1;

    private final SecretGenerator secretGenerator = new DefaultSecretGenerator();
    private final CodeGenerator codeGenerator = new DefaultCodeGenerator(ALGORITHM, DIGITS);
    private final TimeProvider timeProvider = new SystemTimeProvider();

    /** (계정 → 마지막으로 성공한 타임스텝). 동일 스텝 재사용 거부용(리플레이 방지). */
    private final Map<Long, Long> lastUsedStep = new ConcurrentHashMap<>();

    private final AuthProperties.Otp otpProps;

    public OtpService(AuthProperties props) {
        this.otpProps = props.otp();
    }

    /** 새 base32 secret 생성(등록 시작). 확정 전 임시 보관(암호화 저장은 호출자). */
    public String generateSecret() {
        return secretGenerator.generate();
    }

    /**
     * 계정의 리플레이 기록 초기화 — OTP 재등록(setup) 시 호출. 새 secret 으로 다시 등록하면 이전 secret 기준의
     * 스텝 사용 이력은 무의미하므로 비워, 같은 시간 윈도우 안에서도 첫 확정 코드가 통과하도록 한다.
     */
    public void resetReplay(Long adminUserId) {
        lastUsedStep.remove(adminUserId);
    }

    /**
     * provisioning URI — {@code otpauth://totp/{issuer}:{username}?secret=...&issuer=...&algorithm=SHA1&digits=6&period=30}.
     * QR 인코딩과 수동입력(secret 문자열) 양쪽에 쓰인다.
     */
    public String provisioningUri(String username, String secret) {
        String issuer = otpProps.issuer();
        String label = urlEncode(issuer) + ":" + urlEncode(username);
        return "otpauth://totp/" + label
                + "?secret=" + secret
                + "&issuer=" + urlEncode(issuer)
                + "&algorithm=" + ALGORITHM.getFriendlyName()
                + "&digits=" + DIGITS
                + "&period=" + PERIOD_SECONDS;
    }

    /**
     * 코드 검증 — 현재 ±1 스텝 윈도우에서 일치하면 true. 성공 시 해당 (계정, 스텝) 을 기록해 재사용을 막는다.
     * 이미 같은 스텝으로 성공한 코드가 다시 오면(리플레이) false.
     *
     * @param adminUserId 리플레이 추적 키(계정 단위)
     * @param secret      복호화된 base32 secret
     * @param code        사용자 입력 6자리
     */
    public boolean verify(Long adminUserId, String secret, String code) {
        if (code == null || !code.chars().allMatch(Character::isDigit)) {
            return false;
        }
        long currentStep = currentTimeStep();
        for (int offset = -ALLOWED_STEPS; offset <= ALLOWED_STEPS; offset++) {
            long step = currentStep + offset;
            if (matches(secret, code, step)) {
                // 원자적 accept-and-record — check-then-put 레이스 제거(동일 스텝 동시요청 둘 다 통과 방지).
                // step 이 직전 기록값보다 클 때만 갱신하고, 이 호출이 실제로 갱신했을 때만 true.
                return acceptStep(adminUserId, step);
            }
        }
        return false;
    }

    /**
     * (계정 → 마지막 스텝)을 원자적으로 갱신. {@code step > 기존값} 이면 step 으로 교체하고 이 호출이 승자임을
     * 표시(true). 그렇지 않으면(같거나 과거 스텝 = 리플레이/경쟁 패자) 값 변경 없이 false. ConcurrentHashMap.compute
     * 가 키 단위 원자성을 보장하므로 동시 요청 중 정확히 하나만 true 를 받는다.
     */
    private boolean acceptStep(Long adminUserId, long step) {
        // 한 칸짜리 결과 캐리어(람다에서 effectively-final 제약 회피).
        boolean[] accepted = {false};
        lastUsedStep.compute(adminUserId, (key, last) -> {
            if (last == null || step > last) {
                accepted[0] = true;
                return step;
            }
            accepted[0] = false;
            return last;
        });
        return accepted[0];
    }

    private boolean matches(String secret, String code, long step) {
        try {
            return code.equals(codeGenerator.generate(secret, step));
        } catch (CodeGenerationException e) {
            return false;
        }
    }

    private long currentTimeStep() {
        return Math.floorDiv(timeProvider.getTime(), PERIOD_SECONDS);
    }

    private static String urlEncode(String s) {
        return java.net.URLEncoder.encode(s, java.nio.charset.StandardCharsets.UTF_8);
    }
}
