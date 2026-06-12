package com.wowinfo.domain;

import io.r2dbc.postgresql.codec.Json;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import org.springframework.data.domain.Persistable;
import org.springframework.data.relational.core.mapping.Table;

import java.time.OffsetDateTime;

/**
 * site_setting — 사이트 설정 (key-value JSONB) (data-model §4.8).
 * <p>
 * {@code value} 는 키마다 구조가 다른 다형(home_layout/theme_config/스칼라/배열)이라 엔티티 차원에선
 * {@link Json} 으로 보관하고, 키별 해석은 서비스 레이어에서 한다(허용 키 화이트리스트, §4.8).
 * {@code key} 는 String PK(채번 아님)라 {@link Persistable} 로 INSERT/UPDATE 를 명시 제어한다.
 */
@Table("site_setting")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SiteSetting implements Persistable<String> {

    @Id
    private String key;

    private Json value;

    /** 저장 직전 앱 레벨에서 now() 세팅(부록 C.2). */
    private OffsetDateTime updatedAt;

    /** updated_by — 컬럼명 자동 스네이크 변환. */
    private Long updatedBy;

    @Transient
    @Builder.Default
    private boolean isNew = false;

    @Override
    public String getId() {
        return key;
    }

    @Override
    public boolean isNew() {
        return isNew;
    }

    /** 신규 INSERT 의도 명시(String PK 직접 지정). */
    public SiteSetting asNew() {
        this.isNew = true;
        return this;
    }
}
