package com.wowinfo.domain.converter;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wowinfo.domain.jsonb.HomeLayout;
import com.wowinfo.domain.jsonb.HomeLayoutBlock;
import com.wowinfo.domain.jsonb.LayoutBlocks;
import com.wowinfo.domain.jsonb.PenNames;
import com.wowinfo.domain.jsonb.QuickSpec;
import com.wowinfo.domain.jsonb.QuickSpecs;
import com.wowinfo.domain.jsonb.ScoreBar;
import com.wowinfo.domain.jsonb.ScoreBars;
import com.wowinfo.domain.jsonb.SpecGroup;
import com.wowinfo.domain.jsonb.SpecTable;
import com.wowinfo.domain.jsonb.StringList;
import com.wowinfo.domain.jsonb.ThemeConfig;
import com.wowinfo.domain.jsonb.UrlMap;
import io.r2dbc.postgresql.codec.Json;
import org.springframework.core.convert.converter.Converter;
import org.springframework.data.convert.ReadingConverter;
import org.springframework.data.convert.WritingConverter;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;

/**
 * JSONB ↔ 도메인 POJO 컨버터 모음 (data-model 부록 E, §6).
 * <p>
 * 전략: 도메인 엔티티의 JSONB 필드는 타입 안전한 카리어(ScoreBars 등)로 매핑하고,
 * 여기서 카리어 ↔ {@link Json}(io.r2dbc.postgresql.codec) 양방향 컨버터를 제공한다.
 * postgres r2dbc 드라이버가 {@link Json} 을 네이티브 jsonb 로 인코딩하므로 캐스팅이 필요 없다.
 * <p>
 * 쓰기 컨버터는 제네릭 단일 구현을 피한다 — Spring 컨버터 레지스트리가 미해결 타입변수를
 * {@code Object → Json} 으로 등록해 모든 쓰기를 가로챌 수 있다. 그래서 타입별 구상 클래스로 분리.
 * 읽기 컨버터도 {@code Json → X} 로 타입별 분리(고유 카리어 → 충돌 없음).
 * 모든 컨버터는 {@link #all(ObjectMapper)} 로 일괄 등록한다(R2dbcConfig).
 */
public final class JsonbConverters {

    private JsonbConverters() {}

    /** R2dbcCustomConversions 에 등록할 컨버터 전체 목록. */
    public static List<Object> all(ObjectMapper mapper) {
        return List.of(
                // review_detail.score_bars
                new ScoreBarsWriter(mapper), new ScoreBarsReader(mapper),
                // review_detail.pros / cons, category.sub_tags
                new StringListWriter(mapper), new StringListReader(mapper),
                // review_detail.quick_specs
                new QuickSpecsWriter(mapper), new QuickSpecsReader(mapper),
                // review_detail.spec_table
                new SpecTableWriter(mapper), new SpecTableReader(mapper),
                // site_setting[home_layout]
                new HomeLayoutWriter(mapper), new HomeLayoutReader(mapper),
                // category.layout (M20.2 카테고리별 레이아웃)
                new LayoutBlocksWriter(mapper), new LayoutBlocksReader(mapper),
                // site_setting[theme_config]
                new ThemeConfigWriter(mapper), new ThemeConfigReader(mapper),
                // media.variants (사이즈명→URL 맵, M13)
                new UrlMapWriter(mapper), new UrlMapReader(mapper),
                // admin_user.pen_names (작성자 필명 목록, M25)
                new PenNamesWriter(mapper), new PenNamesReader(mapper));
    }

    // ── 공통 직렬화 헬퍼 ──────────────────────────────────────────────────

    private static Json toJson(ObjectMapper mapper, Object payload, String label) {
        try {
            return Json.of(mapper.writeValueAsBytes(payload));
        } catch (IOException e) {
            throw new UncheckedIOException("JSONB 직렬화 실패: " + label, e);
        }
    }

    private static <T> List<T> readList(ObjectMapper mapper, Json source, TypeReference<List<T>> ref) {
        try {
            return mapper.readValue(source.asArray(), ref);
        } catch (IOException e) {
            throw new UncheckedIOException("JSONB 역직렬화 실패: " + ref.getType(), e);
        }
    }

    // ── 쓰기: 카리어 → Json (타입별 구상 클래스) ──────────────────────────

    @WritingConverter
    static final class ScoreBarsWriter implements Converter<ScoreBars, Json> {
        private final ObjectMapper m; ScoreBarsWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(ScoreBars s) { return toJson(m, s.value(), "score_bars"); }
    }

    @WritingConverter
    static final class StringListWriter implements Converter<StringList, Json> {
        private final ObjectMapper m; StringListWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(StringList s) { return toJson(m, s.value(), "string_list"); }
    }

    @WritingConverter
    static final class QuickSpecsWriter implements Converter<QuickSpecs, Json> {
        private final ObjectMapper m; QuickSpecsWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(QuickSpecs s) { return toJson(m, s.value(), "quick_specs"); }
    }

    @WritingConverter
    static final class SpecTableWriter implements Converter<SpecTable, Json> {
        private final ObjectMapper m; SpecTableWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(SpecTable s) { return toJson(m, s.value(), "spec_table"); }
    }

    @WritingConverter
    static final class HomeLayoutWriter implements Converter<HomeLayout, Json> {
        private final ObjectMapper m; HomeLayoutWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(HomeLayout s) { return toJson(m, s.value(), "home_layout"); }
    }

    @WritingConverter
    static final class LayoutBlocksWriter implements Converter<LayoutBlocks, Json> {
        private final ObjectMapper m; LayoutBlocksWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(LayoutBlocks s) { return toJson(m, s.value(), "category_layout"); }
    }

    @WritingConverter
    static final class ThemeConfigWriter implements Converter<ThemeConfig, Json> {
        private final ObjectMapper m; ThemeConfigWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(ThemeConfig s) { return toJson(m, s, "theme_config"); }
    }

    @WritingConverter
    static final class UrlMapWriter implements Converter<UrlMap, Json> {
        private final ObjectMapper m; UrlMapWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(UrlMap s) { return toJson(m, s.value(), "variants"); }
    }

    // ── 읽기: Json → 카리어 ──────────────────────────────────────────────

    @ReadingConverter
    static final class ScoreBarsReader implements Converter<Json, ScoreBars> {
        private final ObjectMapper m; ScoreBarsReader(ObjectMapper m) { this.m = m; }
        @Override public ScoreBars convert(Json s) {
            return new ScoreBars(readList(m, s, new TypeReference<List<ScoreBar>>() {}));
        }
    }

    @ReadingConverter
    static final class StringListReader implements Converter<Json, StringList> {
        private final ObjectMapper m; StringListReader(ObjectMapper m) { this.m = m; }
        @Override public StringList convert(Json s) {
            return new StringList(readList(m, s, new TypeReference<List<String>>() {}));
        }
    }

    @ReadingConverter
    static final class QuickSpecsReader implements Converter<Json, QuickSpecs> {
        private final ObjectMapper m; QuickSpecsReader(ObjectMapper m) { this.m = m; }
        @Override public QuickSpecs convert(Json s) {
            return new QuickSpecs(readList(m, s, new TypeReference<List<QuickSpec>>() {}));
        }
    }

    @ReadingConverter
    static final class SpecTableReader implements Converter<Json, SpecTable> {
        private final ObjectMapper m; SpecTableReader(ObjectMapper m) { this.m = m; }
        @Override public SpecTable convert(Json s) {
            return new SpecTable(readList(m, s, new TypeReference<List<SpecGroup>>() {}));
        }
    }

    @ReadingConverter
    static final class HomeLayoutReader implements Converter<Json, HomeLayout> {
        private final ObjectMapper m; HomeLayoutReader(ObjectMapper m) { this.m = m; }
        @Override public HomeLayout convert(Json s) {
            return new HomeLayout(readList(m, s, new TypeReference<List<HomeLayoutBlock>>() {}));
        }
    }

    @ReadingConverter
    static final class LayoutBlocksReader implements Converter<Json, LayoutBlocks> {
        private final ObjectMapper m; LayoutBlocksReader(ObjectMapper m) { this.m = m; }
        @Override public LayoutBlocks convert(Json s) {
            return new LayoutBlocks(readList(m, s, new TypeReference<List<HomeLayoutBlock>>() {}));
        }
    }

    @ReadingConverter
    static final class ThemeConfigReader implements Converter<Json, ThemeConfig> {
        private final ObjectMapper m; ThemeConfigReader(ObjectMapper m) { this.m = m; }
        @Override public ThemeConfig convert(Json s) {
            try {
                return m.readValue(s.asArray(), ThemeConfig.class);
            } catch (IOException e) {
                throw new UncheckedIOException("JSONB 역직렬화 실패: ThemeConfig", e);
            }
        }
    }

    @ReadingConverter
    static final class UrlMapReader implements Converter<Json, UrlMap> {
        private final ObjectMapper m; UrlMapReader(ObjectMapper m) { this.m = m; }
        @Override public UrlMap convert(Json s) {
            try {
                return new UrlMap(m.readValue(s.asArray(),
                        new TypeReference<java.util.LinkedHashMap<String, String>>() {}));
            } catch (IOException e) {
                throw new UncheckedIOException("JSONB 역직렬화 실패: variants", e);
            }
        }
    }

    // ── admin_user.pen_names (M25) ────────────────────────────────────────

    @WritingConverter
    static final class PenNamesWriter implements Converter<PenNames, Json> {
        private final ObjectMapper m; PenNamesWriter(ObjectMapper m) { this.m = m; }
        @Override public Json convert(PenNames s) { return toJson(m, s.value(), "pen_names"); }
    }

    @ReadingConverter
    static final class PenNamesReader implements Converter<Json, PenNames> {
        private final ObjectMapper m; PenNamesReader(ObjectMapper m) { this.m = m; }
        @Override public PenNames convert(Json s) {
            return new PenNames(readList(m, s, new TypeReference<List<String>>() {}));
        }
    }
}
