package com.wowinfo.service.preview;

import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * PreviewTokenService 단위 테스트 (T6.14, api-spec §5.1.6·§4.11) — 발급/검증·만료·변조 + 시크릿 fail-fast.
 */
class PreviewTokenServiceTest {

    /** 명시 시크릿으로 서비스 생성(Environment 는 프로파일 미지정 — 시크릿이 있으면 무관). */
    private static PreviewTokenService withSecret(String secret) {
        return new PreviewTokenService(secret, new MockEnvironment());
    }

    private final PreviewTokenService service = withSecret("test-secret-key");

    @Test
    void issueThenVerifyRoundTrip() {
        var issued = service.issue(42L);
        assertThat(issued.token()).isNotBlank();
        assertThat(issued.expiresAt()).isNotNull();
        assertThat(service.verify(issued.token())).isEqualTo(42L);
    }

    @Test
    void tamperedTokenFails401() {
        var issued = service.issue(42L);
        String tampered = issued.token().substring(0, issued.token().length() - 2) + "xx";
        assertThatThrownBy(() -> service.verify(tampered))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode())
                .isEqualTo(ErrorCode.UNAUTHENTICATED);
    }

    @Test
    void differentSecretFails401() {
        var issued = service.issue(42L);
        PreviewTokenService other = withSecret("other-secret");
        assertThatThrownBy(() -> other.verify(issued.token()))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode())
                .isEqualTo(ErrorCode.UNAUTHENTICATED);
    }

    @Test
    void malformedTokenFails401() {
        assertThatThrownBy(() -> service.verify("not-a-valid-token"))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.verify(""))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.verify(null))
                .isInstanceOf(ApiException.class);
    }

    // ── 시크릿 fail-fast (team-fix) ──

    @Test
    void blankSecret_nonLocalProfile_failsFast() {
        // prod 등 비-local 프로파일 + 시크릿 미설정 → 기동 실패(하드코딩 폴백 금지).
        MockEnvironment prod = new MockEnvironment();
        prod.setActiveProfiles("prod");
        assertThatThrownBy(() -> new PreviewTokenService("", prod))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new PreviewTokenService(null, prod))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void blankSecret_localProfile_usesEphemeralKey() {
        // local + 시크릿 미설정 → 무작위 임시 키로 기동(예외 없음). 자기 발급 토큰은 자기 검증 통과.
        MockEnvironment local = new MockEnvironment();
        local.setActiveProfiles("local");
        PreviewTokenService dev = new PreviewTokenService("", local);
        var issued = dev.issue(7L);
        assertThat(dev.verify(issued.token())).isEqualTo(7L);

        // 다른 인스턴스(다른 무작위 키)는 검증 실패 — 고정 상수 폴백이 아님을 보증.
        PreviewTokenService dev2 = new PreviewTokenService("", local);
        assertThatThrownBy(() -> dev2.verify(issued.token()))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode())
                .isEqualTo(ErrorCode.UNAUTHENTICATED);
    }
}
