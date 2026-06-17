package com.wowinfo.service.admin;

import com.wowinfo.domain.jsonb.HomeLayoutBlock;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 레이아웃 블록(홈빌더 §6.6) 검증 — 홈 레이아웃과 카테고리 레이아웃(M20.2)이 공유한다.
 * <p>
 * 블록 7종 type 화이트리스트와 type 별 {@code opts} 키 화이트리스트·값 제약(enum/범위)을 강제한다(미허용=422).
 * 누락 키는 프론트 기본값에 위임(여기선 미강제). {@code fieldPrefix}(예: {@code "blocks"} 또는
 * {@code "layout"})로 422 응답의 필드 경로를 호출처 계약에 맞춰 낸다.
 */
@Component
public class LayoutBlockValidator {

    /** 블록 type 화이트리스트(§6.6 + M23 postList). */
    private static final Set<String> BLOCK_TYPES = Set.of(
            "hero", "feed", "grid", "category", "ranking", "ad", "newsletter", "postList");

    /** type 별 opts 허용 키(§6.6 표 + M23). 미허용 키는 422. */
    private static final Map<String, Set<String>> OPTS_KEYS = Map.ofEntries(
            Map.entry("hero", Set.of("title", "source", "postId")),
            Map.entry("feed", Set.of("title", "sort", "category", "postType", "count", "inAd")),
            Map.entry("grid", Set.of("title", "sort", "category", "postType", "count", "cols")),
            Map.entry("category", Set.of("title", "category", "count", "cols")),
            Map.entry("ranking", Set.of("title", "count")),
            Map.entry("ad", Set.of("format", "image", "href", "advertiser", "alt", "newtab", "nofollow", "start", "end")),
            Map.entry("newsletter", Set.of("title", "desc")),
            Map.entry("postList", Set.of("title", "display")));

    private static final Set<String> SORT_VALUES = Set.of("latest", "popular", "title");
    private static final Set<String> POST_TYPE_VALUES = Set.of("all", "article", "review");
    private static final Set<String> HERO_SOURCE_VALUES = Set.of("auto", "manual");
    private static final Set<Integer> COLS_VALUES = Set.of(2, 3, 4);
    private static final Set<String> AD_FORMAT_VALUES = Set.of("leaderboard", "inarticle", "infeed", "box");
    private static final Set<String> POST_LIST_DISPLAY_VALUES = Set.of("grid", "list");

    /** feed/grid/category 블록의 count 상한 — 음수·과대값 방지(프론트 사용 범위 여유분). */
    private static final int MAX_FEED_COUNT = 24;

    /**
     * 블록 배열 검증 (§6.6) — 위반 시 422({@link ApiException#validation}). null 은 빈 배열로 본다.
     *
     * @param blocks      검증 대상 블록 배열
     * @param fieldPrefix 422 필드 경로 접두(예: {@code "blocks"}/{@code "layout"})
     */
    public void validate(List<HomeLayoutBlock> blocks, String fieldPrefix) {
        if (blocks == null) {
            return;
        }
        for (int i = 0; i < blocks.size(); i++) {
            HomeLayoutBlock b = blocks.get(i);
            String path = fieldPrefix + "[" + i + "]";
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
            case "postList" -> requireEnum(opts, "display", POST_LIST_DISPLAY_VALUES, path);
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
}
