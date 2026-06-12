package com.wowinfo.repository;

import com.wowinfo.domain.SiteSetting;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;

/**
 * site_setting 리포지토리 — key-value (data-model §4.8).
 * String PK(key). 신규 저장 시 {@link SiteSetting#asNew()} 로 INSERT 유도(Persistable).
 */
public interface SiteSettingRepository extends ReactiveCrudRepository<SiteSetting, String> {
}
