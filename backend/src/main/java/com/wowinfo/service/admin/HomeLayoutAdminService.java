package com.wowinfo.service.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.SiteSetting;
import com.wowinfo.domain.jsonb.HomeLayoutBlock;
import com.wowinfo.repository.SiteSettingRepository;
import com.wowinfo.service.ThemeService;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.web.dto.HomeLayoutDto;
import com.wowinfo.web.dto.admin.home.HomeLayoutWriteRequest;
import io.r2dbc.postgresql.codec.Json;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 홈 레이아웃 관리 서비스 (api-spec §5.7, data-model §6.6) — SUPER_ADMIN 전용.
 * <p>
 * GET 은 공개 {@link ThemeService#getHomeLayout()} 와 동일 구조(enabled=false·기간 밖 블록 포함)를 반환한다.
 * PUT 은 블록 7종 type·{@code opts} 키 화이트리스트와 값 제약(§6.6 표)을 검증한 뒤 {@code home_layout} 행에
 * upsert 하고 {@link CacheInvalidationService#invalidateAll}("home-layout-saved")로 전 페이지를 무효화한다
 * (홈/전 페이지 영향 — 발행과 동일 정책, §9.2·§9.4).
 */
@Service
public class HomeLayoutAdminService {

    static final String KEY_HOME_LAYOUT = "home_layout";

    private final SiteSettingRepository siteSettingRepository;
    private final ThemeService themeService;
    private final CacheInvalidationService cacheInvalidation;
    private final CurrentAdmin currentAdmin;
    private final TransactionalOperator tx;
    private final ObjectMapper objectMapper;
    private final LayoutBlockValidator blockValidator;

    public HomeLayoutAdminService(SiteSettingRepository siteSettingRepository,
                                  ThemeService themeService,
                                  CacheInvalidationService cacheInvalidation,
                                  CurrentAdmin currentAdmin,
                                  TransactionalOperator tx,
                                  ObjectMapper r2dbcObjectMapper,
                                  LayoutBlockValidator blockValidator) {
        this.siteSettingRepository = siteSettingRepository;
        this.themeService = themeService;
        this.cacheInvalidation = cacheInvalidation;
        this.currentAdmin = currentAdmin;
        this.tx = tx;
        this.objectMapper = r2dbcObjectMapper;
        this.blockValidator = blockValidator;
    }

    /** 관리용 홈 레이아웃 조회 (§5.7 GET) — 공개와 동일 구조(전체 블록 포함). */
    public Mono<HomeLayoutDto> getHomeLayout() {
        return themeService.getHomeLayout();
    }

    /**
     * 홈 레이아웃 저장 (§5.7 PUT) — 블록 검증 후 upsert, 전체 무효화, 갱신본 반환.
     * blocks 누락이면 빈 배열로 간주(전체 비움 의도). 검증 실패 시 422.
     */
    public Mono<HomeLayoutDto> updateHomeLayout(HomeLayoutWriteRequest req) {
        List<HomeLayoutBlock> blocks = req == null || req.blocks() == null ? List.of() : req.blocks();
        blockValidator.validate(blocks, "blocks");

        return currentAdmin.requireId().flatMap(adminId ->
                siteSettingRepository.existsById(KEY_HOME_LAYOUT).flatMap(exists -> {
                    SiteSetting setting = SiteSetting.builder()
                            .key(KEY_HOME_LAYOUT)
                            .value(toJson(blocks))
                            .updatedAt(OffsetDateTime.now())
                            .updatedBy(adminId)
                            .build();
                    if (!exists) {
                        setting.asNew();
                    }
                    return siteSettingRepository.save(setting)
                            .as(tx::transactional)
                            .then(cacheInvalidation.invalidateAll("home-layout-saved"))
                            .then(getHomeLayout());
                }));
    }

    private Json toJson(List<HomeLayoutBlock> blocks) {
        try {
            return Json.of(objectMapper.writeValueAsBytes(blocks));
        } catch (IOException e) {
            throw new UncheckedIOException("home_layout JSONB 직렬화 실패", e);
        }
    }
}
