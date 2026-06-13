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
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import io.r2dbc.postgresql.codec.Json;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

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

    /** 블록 type 화이트리스트(§6.6). */
    private static final Set<String> BLOCK_TYPES = Set.of(
            "hero", "feed", "grid", "category", "ranking", "ad", "newsletter");

    /** type 별 opts 허용 키(§6.6 표). 미허용 키는 422. */
    private static final Map<String, Set<String>> OPTS_KEYS = Map.of(
            "hero", Set.of("title", "source", "postId"),
            "feed", Set.of("title", "sort", "category", "postType", "count", "inAd"),
            "grid", Set.of("title", "sort", "category", "postType", "count", "cols"),
            "category", Set.of("title", "category", "count", "cols"),
            "ranking", Set.of("title", "count"),
            "ad", Set.of("format", "image", "href", "advertiser", "alt", "newtab", "nofollow", "start", "end"),
            "newsletter", Set.of("title", "desc"));

    private static final Set<String> SORT_VALUES = Set.of("latest", "popular", "title");
    private static final Set<String> POST_TYPE_VALUES = Set.of("all", "article", "review");
    private static final Set<String> HERO_SOURCE_VALUES = Set.of("auto", "manual");
    private static final Set<Integer> COLS_VALUES = Set.of(2, 3, 4);
    private static final Set<String> AD_FORMAT_VALUES = Set.of("leaderboard", "inarticle", "infeed", "box");

    /** feed/grid/category 블록의 count 상한 — 음수·과대값 방지(프론트 사용 범위 여유분). */
    private static final int MAX_FEED_COUNT = 24;

    private final SiteSettingRepository siteSettingRepository;
    private final ThemeService themeService;
    private final CacheInvalidationService cacheInvalidation;
    private final CurrentAdmin currentAdmin;
    private final TransactionalOperator tx;
    private final ObjectMapper objectMapper;

    public HomeLayoutAdminService(SiteSettingRepository siteSettingRepository,
                                  ThemeService themeService,
                                  CacheInvalidationService cacheInvalidation,
                                  CurrentAdmin currentAdmin,
                                  TransactionalOperator tx,
                                  ObjectMapper r2dbcObjectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.themeService = themeService;
        this.cacheInvalidation = cacheInvalidation;
        this.currentAdmin = currentAdmin;
        this.tx = tx;
        this.objectMapper = r2dbcObjectMapper;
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
        validateBlocks(blocks);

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

    // ─────────────────────────────── 검증 (§6.6) ───────────────────────────────

    private void validateBlocks(List<HomeLayoutBlock> blocks) {
        for (int i = 0; i < blocks.size(); i++) {
            HomeLayoutBlock b = blocks.get(i);
            String path = "blocks[" + i + "]";
            if (b == null || b.type() == null) {
                throw fail(path + ".type", "블록 type 은 필수입니다.");
            }
            String type = b.type();
            if (!BLOCK_TYPES.contains(type)) {
                throw fail(path + ".type", "알 수 없는 블록 type 입니다: " + type);
            }
            Map<String, Object> opts = b.opts() == null ? Map.of() : b.opts();
            Set<String> allowed = OPTS_KEYS.get(type);
            for (String key : opts.keySet()) {
                if (!allowed.contains(key)) {
                    throw fail(path + ".opts." + key, "알 수 없는 opts 키입니다.");
                }
            }
            validateOptsValues(type, opts, path);
        }
    }

    /** type 별 opts 값 제약(§6.6 표) — enum/범위 위반 시 422. 누락 키는 프론트 기본값 위임(여기선 미강제). */
    private void validateOptsValues(String type, Map<String, Object> opts, String path) {
        switch (type) {
            case "hero" -> requireEnum(opts, "source", HERO_SOURCE_VALUES, path);
            case "feed" -> {
                requireEnum(opts, "sort", SORT_VALUES, path);
                requireEnum(opts, "postType", POST_TYPE_VALUES, path);
                requireIntRange(opts, "count", 1, MAX_FEED_COUNT, path);
            }
            case "grid" -> {
                requireEnum(opts, "sort", SORT_VALUES, path);
                requireEnum(opts, "postType", POST_TYPE_VALUES, path);
                requireIntIn(opts, "cols", COLS_VALUES, path);
                requireIntRange(opts, "count", 1, MAX_FEED_COUNT, path);
            }
            case "category" -> {
                requireIntIn(opts, "cols", COLS_VALUES, path);
                requireIntRange(opts, "count", 1, MAX_FEED_COUNT, path);
            }
            case "ranking" -> requireIntRange(opts, "count", 1, 12, path);
            case "ad" -> requireEnum(opts, "format", AD_FORMAT_VALUES, path);
            default -> { /* newsletter: 자유 텍스트 opts — 추가 제약 없음 */ }
        }
    }

    private void requireEnum(Map<String, Object> opts, String key, Set<String> allowed, String path) {
        Object v = opts.get(key);
        if (v == null) {
            return; // 미지정은 허용(프론트 기본값).
        }
        if (!(v instanceof String s) || !allowed.contains(s)) {
            throw fail(path + ".opts." + key, "허용되지 않은 값입니다: " + v);
        }
    }

    private void requireIntIn(Map<String, Object> opts, String key, Set<Integer> allowed, String path) {
        Integer n = asInt(opts.get(key), path, key);
        if (n != null && !allowed.contains(n)) {
            throw fail(path + ".opts." + key, "허용되지 않은 값입니다: " + n);
        }
    }

    private void requireIntRange(Map<String, Object> opts, String key, int min, int max, String path) {
        Integer n = asInt(opts.get(key), path, key);
        if (n != null && (n < min || n > max)) {
            throw fail(path + ".opts." + key, min + "~" + max + " 범위여야 합니다.");
        }
    }

    /** opts 의 수치값을 Integer 로 해석(JSON 역직렬화 시 Integer/Long/Double 가능). 비수치는 422. */
    private Integer asInt(Object v, String path, String key) {
        if (v == null) {
            return null;
        }
        if (v instanceof Number n) {
            return n.intValue();
        }
        throw fail(path + ".opts." + key, "정수여야 합니다.");
    }

    private static ApiException fail(String field, String message) {
        return ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), Map.of(field, message));
    }

    private Json toJson(List<HomeLayoutBlock> blocks) {
        try {
            return Json.of(objectMapper.writeValueAsBytes(blocks));
        } catch (IOException e) {
            throw new UncheckedIOException("home_layout JSONB 직렬화 실패", e);
        }
    }
}
