package com.wowinfo.repository;

import com.wowinfo.domain.Post;
import io.r2dbc.spi.Readable;
import io.r2dbc.spi.Row;
import org.springframework.data.r2dbc.core.R2dbcEntityTemplate;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * {@link PostRepositoryCustom} 구현 — Spring Data 규약상 {@code <RepositoryName>Impl} 네이밍.
 * <p>
 * 저장은 R2dbcEntityTemplate(updated_at now() 세팅). 목록(§4.1)은 JOIN·동적 필터가 필요해
 * {@link DatabaseClient} 로 raw SQL 을 조립하되, 정렬/필터 키는 enum·바인딩 파라미터로만 받아 인젝션을 막는다.
 * Row → Post 매핑은 template 의 {@code MappingR2dbcConverter} 를 재사용한다(enum/JSONB 컨버터 포함).
 */
@Repository
public class PostRepositoryImpl implements PostRepositoryCustom {

    /**
     * 목록 프로젝션 컬럼 (성능 — 목록은 body 미사용) — 대형 TOAST 컬럼 {@code body} 를 {@code '' AS body} 로
     * 치환해 Postgres 가 본문을 디토스트·전송하지 않게 한다(목록/검색/관리자목록은 {@link com.wowinfo.web.mapper.PostMapper#toSummary}
     * 가 body 를 읽지 않음). 나머지 컬럼은 그대로 매핑해 R2DBC 컨버터(Post 전 속성)가 깨지지 않도록 한다.
     * 상세 경로(findBySlug/findById)는 body 가 필요해 {@code SELECT *} 를 유지한다.
     * <p>
     * ⚠️ post 테이블에 컬럼이 추가되면 여기에도 반영해야 한다(누락 시 목록 매핑이 컬럼부재로 실패). Post 엔티티와 1:1.
     */
    private static final String SUMMARY_COLS =
            "p.id, p.slug, p.type, p.category_id, p.status, p.layout, p.title, p.dek, "
            + "'' AS body, p.cover_image, p.cover_image_alt, p.cover_focus_x, p.cover_focus_y, "
            + "p.author_id, p.author_name, p.read_minutes, p.view_count, p.published_at, "
            + "p.created_at, p.updated_at, p.meta_title, p.meta_description, p.og_image, "
            + "p.canonical_url, p.robots_index";

    private final R2dbcEntityTemplate template;
    private final DatabaseClient client;
    private final TransactionalOperator txOperator;

    public PostRepositoryImpl(R2dbcEntityTemplate template, TransactionalOperator txOperator) {
        this.template = template;
        this.client = template.getDatabaseClient();
        this.txOperator = txOperator;
    }

    @Override
    public Mono<Post> saveTouching(Post post) {
        post.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return post.getId() == null
                ? template.insert(post)
                : template.update(post);
    }

    @Override
    public Flux<Post> findPublishedList(PostListQuery q) {
        StringBuilder sql = new StringBuilder("SELECT ").append(SUMMARY_COLS).append(" FROM post p");
        appendJoins(sql, q, true);
        appendWhere(sql, q);
        sql.append(" ORDER BY ").append(q.sort().orderByClause());
        sql.append(" LIMIT :size OFFSET :offset");

        DatabaseClient.GenericExecuteSpec spec = bindFilters(client.sql(sql.toString()), q)
                .bind("size", q.size())
                .bind("offset", q.offset());
        return spec.map(this::mapPost).all();
    }

    @Override
    public Mono<Long> countPublishedList(PostListQuery q) {
        // tag join 만 행을 곱으로 늘리므로 그 경우에만 DISTINCT — category join 은 1:1 이라 count(*) 로 충분.
        String countExpr = q.tagSlug() != null ? "count(DISTINCT p.id)" : "count(*)";
        StringBuilder sql = new StringBuilder("SELECT ").append(countExpr).append(" FROM post p");
        // count 에는 정렬용 review join 이 불필요하다(rating 정렬이어도 필터에만 join 적용).
        appendJoins(sql, q, false);
        appendWhere(sql, q);

        return bindFilters(client.sql(sql.toString()), q)
                .map((row, meta) -> row.get(0, Long.class))
                .one()
                .defaultIfEmpty(0L);
    }

    @Override
    public Mono<Map<Long, BigDecimal>> findOverallScores(Collection<Long> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Mono.just(Map.of());
        }
        return client.sql("SELECT post_id, overall_score FROM review_detail WHERE post_id IN (:ids)")
                .bind("ids", List.copyOf(postIds))
                .map((row, meta) -> Map.entry(
                        row.get("post_id", Long.class),
                        row.get("overall_score", BigDecimal.class)))
                .all()
                .collect(LinkedHashMap::new, (m, e) -> m.put(e.getKey(), e.getValue()));
    }

    @Override
    public Flux<Post> search(SearchQuery q) {
        StringBuilder sql = new StringBuilder("SELECT ").append(SUMMARY_COLS).append(" FROM post p");
        appendSearchJoinsAndWhere(sql, q);
        sql.append(" ORDER BY ").append(searchOrderBy(q));
        sql.append(" LIMIT :size OFFSET :offset");

        DatabaseClient.GenericExecuteSpec spec = bindSearch(client.sql(sql.toString()), q)
                .bind("size", q.size())
                .bind("offset", q.offset());
        return spec.map(this::mapPost).all();
    }

    @Override
    public Mono<Long> countSearch(SearchQuery q) {
        // tag join 만 행을 곱으로 늘리므로 그 경우에만 DISTINCT(없으면 count(*)).
        String countExpr = q.tagSlug() != null ? "count(DISTINCT p.id)" : "count(*)";
        StringBuilder sql = new StringBuilder("SELECT ").append(countExpr).append(" FROM post p");
        appendSearchJoinsAndWhere(sql, q);
        return bindSearch(client.sql(sql.toString()), q)
                .map((row, meta) -> row.get(0, Long.class))
                .one()
                .defaultIfEmpty(0L);
    }

    @Override
    public Flux<Post> findAdminList(AdminPostQuery q) {
        StringBuilder sql = new StringBuilder("SELECT ").append(SUMMARY_COLS).append(" FROM post p");
        appendAdminJoins(sql, q);
        appendAdminWhere(sql, q);
        sql.append(" ORDER BY ").append(q.sort().orderByClause());
        sql.append(" LIMIT :size OFFSET :offset");

        DatabaseClient.GenericExecuteSpec spec = bindAdminFilters(client.sql(sql.toString()), q)
                .bind("size", q.size())
                .bind("offset", q.offset());
        return spec.map(this::mapPost).all();
    }

    @Override
    public Mono<Long> countAdminList(AdminPostQuery q) {
        // admin 은 category join(1:1)만 — 행이 곱으로 늘지 않아 DISTINCT 불필요(count(*)).
        StringBuilder sql = new StringBuilder("SELECT count(*) FROM post p");
        appendAdminJoins(sql, q);
        appendAdminWhere(sql, q);
        return bindAdminFilters(client.sql(sql.toString()), q)
                .map((row, meta) -> row.get(0, Long.class))
                .one()
                .defaultIfEmpty(0L);
    }

    @Override
    public Mono<Boolean> existsBySlug(String slug) {
        return client.sql("SELECT 1 FROM post WHERE slug = :slug")
                .bind("slug", slug)
                .fetch().first()
                .hasElement();
    }

    @Override
    public Mono<Boolean> existsBySlugExcludingId(String slug, Long excludeId) {
        return client.sql("SELECT 1 FROM post WHERE slug = :slug AND id <> :id")
                .bind("slug", slug)
                .bind("id", excludeId)
                .fetch().first()
                .hasElement();
    }

    @Override
    public Mono<long[]> dashboardStats() {
        // 단일 집계 — count(*)·발행/임시 분기·view_count 합(누적 4값, X-21).
        return client.sql("""
                        SELECT count(*) AS posts,
                               count(*) FILTER (WHERE status = 'PUBLISHED') AS published,
                               count(*) FILTER (WHERE status = 'DRAFT') AS drafts,
                               COALESCE(sum(view_count), 0) AS total_views
                        FROM post
                        """)
                .map((row, meta) -> new long[] {
                        nz(row.get("posts", Long.class)),
                        nz(row.get("published", Long.class)),
                        nz(row.get("drafts", Long.class)),
                        nz(row.get("total_views", Long.class))})
                .one()
                .defaultIfEmpty(new long[] {0L, 0L, 0L, 0L});
    }

    private static long nz(Long v) {
        return v == null ? 0L : v;
    }

    private void appendAdminJoins(StringBuilder sql, AdminPostQuery q) {
        if (q.categorySlug() != null) {
            sql.append(" JOIN category c ON c.id = p.category_id");
        }
    }

    private void appendAdminWhere(StringBuilder sql, AdminPostQuery q) {
        List<String> conds = new ArrayList<>();
        switch (q.statusFilter()) {
            case PUBLISHED -> conds.add("p.status = 'PUBLISHED'");
            // 예약 = DRAFT ∧ 미래 published_at(X-3/D-6). DRAFT 필터는 예약을 포함한 전체 임시저장.
            case DRAFT -> conds.add("p.status = 'DRAFT'");
            case SCHEDULED -> conds.add("p.status = 'DRAFT' AND p.published_at > now()");
            case ALL -> { /* 상태 무조건 — 전체 */ }
        }
        if (q.categorySlug() != null) {
            conds.add("c.slug = :categorySlug");
        }
        if (q.type() != null) {
            conds.add("p.type = :type");
        }
        if (q.q() != null) {
            conds.add("p.title ILIKE :qPattern ESCAPE '\\'");
        }
        if (!conds.isEmpty()) {
            sql.append(" WHERE ").append(String.join(" AND ", conds));
        }
    }

    private DatabaseClient.GenericExecuteSpec bindAdminFilters(DatabaseClient.GenericExecuteSpec spec,
                                                               AdminPostQuery q) {
        if (q.categorySlug() != null) {
            spec = spec.bind("categorySlug", q.categorySlug());
        }
        if (q.type() != null) {
            spec = spec.bind("type", q.type().name());
        }
        if (q.q() != null) {
            spec = spec.bind("qPattern", "%" + escapeLike(q.q()) + "%");
        }
        return spec;
    }

    @Override
    public Mono<Long> applyViewStats(Map<Long, Long> viewDeltas,
                                     Map<PostSourceKey, Long> sourceDeltas,
                                     Map<ReferrerKey, Long> referrerDeltas) {
        if (isEmpty(viewDeltas) && isEmpty(sourceDeltas) && isEmpty(referrerDeltas)) {
            return Mono.just(0L);
        }
        // 문장별 순차(concatMap) 실행 — 플러시 주기당 1회라 건수가 작고, 단일 인스턴스 전제(D-5).
        // 세 흐름을 concat 한 뒤 단일 reactive 트랜잭션으로 원자화한다(H-1, M26 §4.5): 트랜잭션 경계가
        // 없으면 R2DBC 가 statement 마다 auto-commit 해 중간 실패 시 앞선 문장만 커밋되고, 호출자는 실패로
        // 보아 전량 재시도한다(=이중 카운트). 셋을 한 트랜잭션에 묶어야 "실패 시 세 버퍼 모두 미차감" 재시도가
        // 안전해지고 두 롤업의 합 일치(M26-D6)도 깨지지 않는다.
        Flux<Long> writes = Flux.concat(
                viewCountUpdates(viewDeltas),
                postSourceUpserts(sourceDeltas),
                referrerUpserts(referrerDeltas));
        return writes.as(txOperator::transactional)
                .reduce(0L, Long::sum);
    }

    /** {@code post.view_count += delta}. 삭제된 글은 0행 갱신으로 무해하게 지나간다. */
    private Flux<Long> viewCountUpdates(Map<Long, Long> deltas) {
        return positiveEntries(deltas)
                .concatMap(e -> client.sql("UPDATE post SET view_count = view_count + :delta WHERE id = :id")
                        .bind("delta", e.getValue())
                        .bind("id", e.getKey())
                        .fetch()
                        .rowsUpdated());
    }

    /**
     * {@code post_source_daily} UPSERT — 같은 키가 이미 있으면 누적 가산.
     * <p>
     * {@code INSERT ... SELECT ... WHERE EXISTS} 형태인 이유: 이 테이블은 {@code post} 에 FK 를 갖고 있어,
     * increment 이후 flush 이전에 글이 삭제되면 단순 VALUES INSERT 는 FK 위반으로 트랜잭션 전체를 영구히
     * 실패시킨다(버퍼 미차감 → 매 주기 동일 실패 → 통계 반영 전면 정지). EXISTS 가스킷이 삭제된 글의 delta 를
     * 조용히 버려 {@code view_count} UPDATE 의 0행 무시와 동일한 내성을 준다.
     */
    private Flux<Long> postSourceUpserts(Map<PostSourceKey, Long> deltas) {
        return positiveEntries(deltas)
                .concatMap(e -> client.sql("""
                                INSERT INTO post_source_daily (day, post_id, source, views)
                                SELECT :day, :postId, :source, :delta
                                WHERE EXISTS (SELECT 1 FROM post WHERE id = :postId)
                                ON CONFLICT (day, post_id, source)
                                DO UPDATE SET views = post_source_daily.views + EXCLUDED.views
                                """)
                        .bind("day", e.getKey().day())
                        .bind("postId", e.getKey().postId())
                        .bind("source", e.getKey().source().name())
                        .bind("delta", e.getValue())
                        .fetch()
                        .rowsUpdated());
    }

    /**
     * {@code referrer_daily} UPSERT — 같은 키가 이미 있으면 누적 가산. FK 가 없어 EXISTS 가스킷이 불필요하다.
     * <p>
     * PK 가 {@code (day, host)} 라 {@code source} 는 충돌 시 갱신하지 않는다 — source 는 host 에 함수 종속
     * (M26-D8)이라 같은 날 같은 호스트가 두 source 를 가질 수 없기 때문. 분류 규칙을 바꾼 당일에만 먼저 들어온
     * source 가 유지되며, 이는 "과거 행의 source 는 옛 값을 유지"라는 M26-D8 의 수용 부작용과 같은 성질이다.
     */
    private Flux<Long> referrerUpserts(Map<ReferrerKey, Long> deltas) {
        return positiveEntries(deltas)
                .concatMap(e -> client.sql("""
                                INSERT INTO referrer_daily (day, host, source, views)
                                VALUES (:day, :host, :source, :delta)
                                ON CONFLICT (day, host)
                                DO UPDATE SET views = referrer_daily.views + EXCLUDED.views
                                """)
                        .bind("day", e.getKey().day())
                        .bind("host", e.getKey().host())
                        .bind("source", e.getKey().source().name())
                        .bind("delta", e.getValue())
                        .fetch()
                        .rowsUpdated());
    }

    @Override
    public Flux<String> findReferrerHosts(LocalDate day) {
        // 상한은 잔여 범주(REFERRAL)에만 적용되므로 SEARCH·SOCIAL 행과 (other) 버킷 자신은 제외한다.
        return client.sql("""
                        SELECT host FROM referrer_daily
                        WHERE day = :day AND source = 'REFERRAL' AND host <> '(other)'
                        """)
                .bind("day", day)
                .map((row, meta) -> row.get("host", String.class))
                .all();
    }

    private static boolean isEmpty(Map<?, ?> map) {
        return map == null || map.isEmpty();
    }

    /** null·0 delta 를 걸러낸 엔트리 스트림 — 빈 맵이면 빈 Flux(문장 미발행). */
    private static <K> Flux<Map.Entry<K, Long>> positiveEntries(Map<K, Long> deltas) {
        return isEmpty(deltas)
                ? Flux.empty()
                : Flux.fromIterable(deltas.entrySet())
                        .filter(e -> e.getValue() != null && e.getValue() != 0L);
    }

    private void appendSearchJoinsAndWhere(StringBuilder sql, SearchQuery q) {
        if (q.tagSlug() != null) {
            sql.append(" JOIN post_tag pt ON pt.post_id = p.id JOIN tag t ON t.id = pt.tag_id");
        }
        List<String> conds = new ArrayList<>();
        // 예약 발행은 status=DRAFT 유지(D-6/X-3, 스케줄러가 도래 시 PUBLISHED 전환)라 status 단독으로 충분.
        conds.add("p.status = 'PUBLISHED'");
        if (q.q() != null) {
            // title·body 부분 일치(ILIKE). trigram GIN(post_title_trgm_idx)이 title 매칭을 가속.
            // 사용자 입력의 % _ \ 는 리터럴로 취급(escapeLike + ESCAPE '\') — "50%" 같은 검색어 오매칭 방지.
            conds.add("(p.title ILIKE :qPattern ESCAPE '\\' OR p.body ILIKE :qPattern ESCAPE '\\')");
        }
        if (q.tagSlug() != null) {
            conds.add("t.slug = :tagSlug");
        }
        sql.append(" WHERE ").append(String.join(" AND ", conds));
    }

    /** relevance: 제목 매칭 우선(0) → 본문만 매칭(1), 그다음 최신. q 없으면 latest 로 폴백. */
    private String searchOrderBy(SearchQuery q) {
        return switch (q.sort()) {
            case POPULAR -> "p.view_count DESC, p.id DESC";
            case LATEST -> "p.published_at DESC NULLS LAST, p.id DESC";
            case RELEVANCE -> (q.q() != null)
                    ? "CASE WHEN p.title ILIKE :qPattern ESCAPE '\\' THEN 0 ELSE 1 END, "
                            + "p.published_at DESC NULLS LAST, p.id DESC"
                    : "p.published_at DESC NULLS LAST, p.id DESC";
        };
    }

    private DatabaseClient.GenericExecuteSpec bindSearch(DatabaseClient.GenericExecuteSpec spec, SearchQuery q) {
        if (q.q() != null) {
            spec = spec.bind("qPattern", "%" + escapeLike(q.q()) + "%");
        }
        if (q.tagSlug() != null) {
            spec = spec.bind("tagSlug", q.tagSlug());
        }
        return spec;
    }

    /**
     * LIKE/ILIKE 와일드카드 이스케이프 — 사용자 검색어의 {@code \ % _} 를 리터럴로 취급(ESCAPE '\' 동반).
     * 백슬래시를 먼저 치환해 뒤에 추가되는 이스케이프 백슬래시가 중복 처리되지 않게 한다.
     */
    private static String escapeLike(String input) {
        return input.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    // ── 동적 SQL 조립 ──

    /**
     * @param withReviewJoin true 면 rating 정렬용 LEFT JOIN review_detail 을 포함한다(목록 쿼리).
     *                       count 쿼리는 정렬이 없으므로 false.
     */
    private void appendJoins(StringBuilder sql, PostListQuery q, boolean withReviewJoin) {
        if (q.categorySlug() != null) {
            sql.append(" JOIN category c ON c.id = p.category_id");
        }
        if (q.tagSlug() != null) {
            sql.append(" JOIN post_tag pt ON pt.post_id = p.id JOIN tag t ON t.id = pt.tag_id");
        }
        if (withReviewJoin && q.sort().needsReviewJoin()) {
            sql.append(" LEFT JOIN review_detail rd ON rd.post_id = p.id");
        }
    }

    private void appendWhere(StringBuilder sql, PostListQuery q) {
        List<String> conds = new ArrayList<>();
        // PUBLISHED + 발행도래(예약 제외) — 항상 강제.
        // 예약 발행은 status=DRAFT 유지(D-6/X-3, 스케줄러가 도래 시 PUBLISHED 전환)라 status 단독으로 충분.
        conds.add("p.status = 'PUBLISHED'");
        if (q.categorySlug() != null) {
            conds.add("c.slug = :categorySlug");
        }
        if (q.type() != null) {
            conds.add("p.type = :type");
        }
        if (q.tagSlug() != null) {
            conds.add("t.slug = :tagSlug");
        }
        sql.append(" WHERE ").append(String.join(" AND ", conds));
    }

    private DatabaseClient.GenericExecuteSpec bindFilters(DatabaseClient.GenericExecuteSpec spec,
                                                          PostListQuery q) {
        if (q.categorySlug() != null) {
            spec = spec.bind("categorySlug", q.categorySlug());
        }
        if (q.type() != null) {
            spec = spec.bind("type", q.type().name());
        }
        if (q.tagSlug() != null) {
            spec = spec.bind("tagSlug", q.tagSlug());
        }
        return spec;
    }

    /** Row → Post (template 컨버터 재사용 — enum/JSONB/타입 변환 일관). map() Function 오버로드는 Readable 입력. */
    private Post mapPost(Readable readable) {
        return template.getConverter().read(Post.class, (Row) readable);
    }
}
