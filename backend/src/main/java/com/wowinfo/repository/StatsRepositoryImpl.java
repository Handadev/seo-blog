package com.wowinfo.repository;

import com.wowinfo.domain.enums.ReferrerSource;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Repository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * {@link StatsRepository} 구현(M26 T26.6) — 전부 raw SQL 집계, 엔티티 매핑 없음.
 * <p>
 * <b>0-채움 시계열</b>: {@code generate_series(:from, :to, interval '1 day')} 로 기간 내 모든 날짜를 만든 뒤
 * {@code date_trunc(:unit, ..)} 로 접어 버킷 후보를 뽑고(day/week/month 무관 동일 SQL), 실데이터를
 * LEFT JOIN 해 빈 버킷도 0으로 채운다(design-brief §2.3 "0 으로 이어 그림"). unit 은 호출부가
 * 화이트리스트로 검증한 값만 바인딩한다(호출부 계약 — 이 클래스는 재검증하지 않는다).
 */
@Repository
public class StatsRepositoryImpl implements StatsRepository {

    private final DatabaseClient client;

    public StatsRepositoryImpl(DatabaseClient client) {
        this.client = client;
    }

    @Override
    public Mono<Long> sumViews(LocalDate from, LocalDate to) {
        return client.sql("SELECT COALESCE(SUM(views), 0) AS total FROM post_source_daily "
                        + "WHERE day BETWEEN :from AND :to")
                .bind("from", from).bind("to", to)
                .map((row, meta) -> row.get("total", Long.class))
                .one().defaultIfEmpty(0L);
    }

    @Override
    public Mono<Map<ReferrerSource, Long>> sourceBreakdown(LocalDate from, LocalDate to) {
        return client.sql("SELECT source, SUM(views) AS views FROM post_source_daily "
                        + "WHERE day BETWEEN :from AND :to GROUP BY source")
                .bind("from", from).bind("to", to)
                .map((row, meta) -> Map.entry(
                        ReferrerSource.valueOf(row.get("source", String.class)),
                        row.get("views", Long.class)))
                .all()
                .collectMap(Map.Entry::getKey, Map.Entry::getValue)
                .map(StatsRepositoryImpl::fillAllSources);
    }

    @Override
    public Mono<Map<ReferrerSource, Long>> sourceBreakdownForPost(long postId, LocalDate from, LocalDate to) {
        return client.sql("SELECT source, SUM(views) AS views FROM post_source_daily "
                        + "WHERE post_id = :postId AND day BETWEEN :from AND :to GROUP BY source")
                .bind("postId", postId).bind("from", from).bind("to", to)
                .map((row, meta) -> Map.entry(
                        ReferrerSource.valueOf(row.get("source", String.class)),
                        row.get("views", Long.class)))
                .all()
                .collectMap(Map.Entry::getKey, Map.Entry::getValue)
                .map(StatsRepositoryImpl::fillAllSources);
    }

    @Override
    public Mono<Long> sumAllTimeViews() {
        return client.sql("SELECT COALESCE(SUM(view_count), 0) AS total FROM post")
                .map((row, meta) -> row.get("total", Long.class))
                .one().defaultIfEmpty(0L);
    }

    @Override
    public Mono<LocalDate> minDay() {
        // MIN() 은 GROUP BY 없는 전역 집계라 테이블이 비어 있어도 행 1개(min_day=NULL)를 반환한다.
        // Reactor map()/DatabaseClient.map() 은 매퍼가 null 을 리턴하면 NPE 를 던지므로(Reactive Streams
        // null 금지 규약) Optional 로 감싸 null-safe 하게 처리한다.
        return client.sql("SELECT MIN(day) AS min_day FROM post_source_daily")
                .map((row, meta) -> Optional.ofNullable(row.get("min_day", LocalDate.class)))
                .one()
                .flatMap(opt -> opt.map(Mono::just).orElseGet(Mono::empty));
    }

    @Override
    public Flux<Bucket> timeseries(LocalDate from, LocalDate to, String unit) {
        String sql = """
                SELECT b.bucket, COALESCE(SUM(d.views), 0) AS views
                FROM (
                  SELECT DISTINCT date_trunc(:unit, gs)::date AS bucket
                  FROM generate_series(:from::date, :to::date, interval '1 day') AS gs
                ) b
                LEFT JOIN post_source_daily d
                  ON date_trunc(:unit, d.day) = b.bucket AND d.day BETWEEN :from AND :to
                GROUP BY b.bucket
                ORDER BY b.bucket
                """;
        return client.sql(sql)
                .bind("unit", unit).bind("from", from).bind("to", to)
                .map((row, meta) -> new Bucket(row.get("bucket", LocalDate.class), row.get("views", Long.class)))
                .all();
    }

    @Override
    public Flux<Bucket> timeseriesForPost(long postId, LocalDate from, LocalDate to, String unit) {
        String sql = """
                SELECT b.bucket, COALESCE(SUM(d.views), 0) AS views
                FROM (
                  SELECT DISTINCT date_trunc(:unit, gs)::date AS bucket
                  FROM generate_series(:from::date, :to::date, interval '1 day') AS gs
                ) b
                LEFT JOIN post_source_daily d
                  ON date_trunc(:unit, d.day) = b.bucket AND d.day BETWEEN :from AND :to
                  AND d.post_id = :postId
                GROUP BY b.bucket
                ORDER BY b.bucket
                """;
        return client.sql(sql)
                .bind("unit", unit).bind("from", from).bind("to", to).bind("postId", postId)
                .map((row, meta) -> new Bucket(row.get("bucket", LocalDate.class), row.get("views", Long.class)))
                .all();
    }

    @Override
    public Flux<PostRankRow> postsPage(LocalDate from, LocalDate to, String orderBy, int limit, int offset) {
        String sql = "SELECT p.id AS post_id, p.title, p.slug, c.name AS category_name, "
                + "COALESCE(SUM(d.views), 0) AS views, "
                + "COALESCE(SUM(d.views) FILTER (WHERE d.source = 'SEARCH'), 0) AS search_views, "
                + "COALESCE(SUM(d.views) FILTER (WHERE d.source = 'SOCIAL'), 0) AS social_views, "
                + "COALESCE(SUM(d.views) FILTER (WHERE d.source = 'REFERRAL'), 0) AS referral_views, "
                + "COALESCE(SUM(d.views) FILTER (WHERE d.source = 'DIRECT'), 0) AS direct_views, "
                + "COALESCE(SUM(d.views) FILTER (WHERE d.source = 'INTERNAL'), 0) AS internal_views "
                + "FROM post_source_daily d "
                + "JOIN post p ON p.id = d.post_id "
                + "LEFT JOIN category c ON c.id = p.category_id "
                + "WHERE d.day BETWEEN :from AND :to "
                + "GROUP BY p.id, p.title, p.slug, c.name, p.published_at "
                + "ORDER BY " + orderBy + " "
                + "LIMIT :limit OFFSET :offset";
        return client.sql(sql)
                .bind("from", from).bind("to", to).bind("limit", limit).bind("offset", offset)
                .map((row, meta) -> new PostRankRow(
                        row.get("post_id", Long.class),
                        row.get("title", String.class),
                        row.get("slug", String.class),
                        row.get("category_name", String.class),
                        row.get("views", Long.class),
                        row.get("search_views", Long.class),
                        row.get("social_views", Long.class),
                        row.get("referral_views", Long.class),
                        row.get("direct_views", Long.class),
                        row.get("internal_views", Long.class)))
                .all();
    }

    @Override
    public Mono<Long> postsCount(LocalDate from, LocalDate to) {
        return client.sql("SELECT COUNT(DISTINCT d.post_id) AS cnt FROM post_source_daily d "
                        + "WHERE d.day BETWEEN :from AND :to")
                .bind("from", from).bind("to", to)
                .map((row, meta) -> row.get("cnt", Long.class))
                .one().defaultIfEmpty(0L);
    }

    @Override
    public Mono<PostMeta> findPostMeta(long postId) {
        return client.sql("SELECT p.id AS post_id, p.title, p.slug, c.name AS category_name, "
                        + "p.published_at, p.view_count "
                        + "FROM post p LEFT JOIN category c ON c.id = p.category_id "
                        + "WHERE p.id = :postId")
                .bind("postId", postId)
                .map((row, meta) -> new PostMeta(
                        row.get("post_id", Long.class),
                        row.get("title", String.class),
                        row.get("slug", String.class),
                        row.get("category_name", String.class),
                        row.get("published_at", OffsetDateTime.class),
                        row.get("view_count", Long.class) == null ? 0L : row.get("view_count", Long.class)))
                .one();
    }

    @Override
    public Mono<Map<ReferrerSource, Long>> referrerSourceTotals(LocalDate from, LocalDate to,
                                                                 boolean includeInternal) {
        String sql = "SELECT source, SUM(views) AS views FROM referrer_daily "
                + "WHERE day BETWEEN :from AND :to "
                + (includeInternal ? "" : "AND source <> 'INTERNAL' ")
                + "GROUP BY source";
        return client.sql(sql)
                .bind("from", from).bind("to", to)
                .map((row, meta) -> Map.entry(
                        ReferrerSource.valueOf(row.get("source", String.class)),
                        row.get("views", Long.class)))
                .all()
                .collectMap(Map.Entry::getKey, Map.Entry::getValue)
                .map(present -> fillSources(present, includeInternal));
    }

    @Override
    public Flux<HostRow> referrerHosts(LocalDate from, LocalDate to, boolean includeInternal) {
        String sql = "SELECT host, source, SUM(views) AS views FROM referrer_daily "
                + "WHERE day BETWEEN :from AND :to "
                + (includeInternal ? "" : "AND source <> 'INTERNAL' ")
                + "GROUP BY host, source ORDER BY views DESC, host ASC";
        return client.sql(sql)
                .bind("from", from).bind("to", to)
                .map((row, meta) -> new HostRow(
                        row.get("host", String.class),
                        ReferrerSource.valueOf(row.get("source", String.class)),
                        row.get("views", Long.class)))
                .all();
    }

    /** ORDER BY 절 화이트리스트(posts 랭킹 정렬) — 임의 컬럼/SQL 주입 차단. sort 미인식값은 views(기본) 폴백. */
    public static String postsOrderBy(String sort) {
        if (sort == null) {
            return "views DESC, p.id ASC";
        }
        return switch (sort.trim().toLowerCase(Locale.ROOT)) {
            case "title" -> "p.title ASC, p.id ASC";
            case "recent" -> "p.published_at DESC NULLS LAST, p.id DESC";
            default -> "views DESC, p.id ASC"; // "views" 및 미인식값 폴백
        };
    }

    /** source 5종 전부를 0 기본값으로 채운 뒤 실데이터로 덮어쓴다(순서: enum 선언 순 = design-brief §1.6 순서). */
    private static Map<ReferrerSource, Long> fillAllSources(Map<ReferrerSource, Long> present) {
        Map<ReferrerSource, Long> full = new LinkedHashMap<>();
        for (ReferrerSource s : ReferrerSource.values()) {
            full.put(s, present.getOrDefault(s, 0L));
        }
        return full;
    }

    /** includeInternal=false 면 INTERNAL 키 자체를 생략(0 이 아니라 제외 — design-brief §2.4 의미론). */
    private static Map<ReferrerSource, Long> fillSources(Map<ReferrerSource, Long> present, boolean includeInternal) {
        Map<ReferrerSource, Long> full = new LinkedHashMap<>();
        for (ReferrerSource s : ReferrerSource.values()) {
            if (s == ReferrerSource.INTERNAL && !includeInternal) {
                continue;
            }
            full.put(s, present.getOrDefault(s, 0L));
        }
        return full;
    }
}
