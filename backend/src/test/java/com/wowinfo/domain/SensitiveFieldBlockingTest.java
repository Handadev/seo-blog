package com.wowinfo.domain;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.projection.AdminUserPublic;
import org.junit.jupiter.api.Test;

import java.lang.reflect.RecordComponent;
import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 민감 필드 차단 구조 검증 (T1.4 AC, data-model §4.2 / X-10).
 * <p>
 * 경계는 {@link AdminUserPublic} 공개 프로젝션이다 — 엔티티→응답 변환은 이 타입을 거치므로
 * password_hash·otp_secret 이 구조적으로 제외된다. Testcontainers 불필요(순수 단위 테스트).
 */
class SensitiveFieldBlockingTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void adminUserPublic_excludesSensitiveFields_byStructure() {
        // 공개 프로젝션 레코드 컴포넌트에 민감 필드가 애초에 없다.
        var names = Arrays.stream(AdminUserPublic.class.getRecordComponents())
                .map(RecordComponent::getName)
                .toList();
        assertThat(names)
                .doesNotContain("passwordHash", "otpSecret")
                .contains("username", "role", "displayName");
    }

    @Test
    void from_mapsOnlyPublicFields() {
        AdminUser entity = AdminUser.builder()
                .id(1L)
                .username("admin")
                .passwordHash("$2a$10$super-secret-hash")
                .otpSecret("BASE32SECRET")
                .role(AdminRole.SUPER_ADMIN)
                .displayName("운영자")
                .isActive(true)
                .otpEnabled(false)
                .build();

        AdminUserPublic pub = AdminUserPublic.from(entity);

        assertThat(pub.username()).isEqualTo("admin");
        assertThat(pub.role()).isEqualTo(AdminRole.SUPER_ADMIN);
        assertThat(pub.displayName()).isEqualTo("운영자");
    }

    @Test
    void jsonSerialization_omitsSensitiveFields() throws Exception {
        // 1차 방어: 엔티티를 직접 직렬화해도 @JsonIgnore 로 민감 필드가 빠진다.
        AdminUser entity = AdminUser.builder()
                .id(1L)
                .username("admin")
                .passwordHash("$2a$10$super-secret-hash")
                .otpSecret("BASE32SECRET")
                .role(AdminRole.EDITOR)
                .displayName("운영자")
                .build();

        String entityJson = mapper.writeValueAsString(entity);
        assertThat(entityJson)
                .doesNotContain("super-secret-hash")
                .doesNotContain("BASE32SECRET")
                .doesNotContain("passwordHash")
                .doesNotContain("otpSecret");

        // 공개 프로젝션 직렬화도 민감값 미포함
        String pubJson = mapper.writeValueAsString(AdminUserPublic.from(entity));
        assertThat(pubJson)
                .doesNotContain("super-secret-hash")
                .doesNotContain("BASE32SECRET");
    }
}
