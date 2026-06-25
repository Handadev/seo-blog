package com.wowinfo.repository;

import com.wowinfo.domain.Media;
import io.r2dbc.spi.Readable;
import io.r2dbc.spi.Row;
import org.springframework.data.r2dbc.core.R2dbcEntityTemplate;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Repository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * {@link MediaRepositoryCustom} 구현 — Spring Data 규약상 {@code <RepositoryName>Impl} 네이밍.
 * <p>
 * dedup 조회·페이징 검색은 {@link DatabaseClient} raw SQL 로 조립하되 정렬은 고정·필터는 바인딩 파라미터로만
 * 받아 인젝션을 막는다(PostRepositoryImpl 패턴). Row → Media 매핑은 template 의 {@code MappingR2dbcConverter}
 * 를 재사용한다(JSONB variants 컨버터 포함). 삭제 ref-count 는 post.body LIKE 전수 검사이며, 사용자 url 의
 * {@code % _ \} 는 이스케이프해 ESCAPE '\' 와 함께 리터럴로 취급한다.
 */
@Repository
public class MediaRepositoryImpl implements MediaRepositoryCustom {

    private final R2dbcEntityTemplate template;
    private final DatabaseClient client;

    public MediaRepositoryImpl(R2dbcEntityTemplate template) {
        this.template = template;
        this.client = template.getDatabaseClient();
    }

    @Override
    public Mono<Media> findByContentHashAndFormat(String contentHash, String format) {
        return client.sql("SELECT * FROM media WHERE content_hash = :hash AND format = :format")
                .bind("hash", contentHash)
                .bind("format", format)
                .map(this::mapMedia)
                .one();
    }

    @Override
    public Flux<Media> findPage(String q, boolean bookmarkedOnly, int size, int offset) {
        return findPage(q, bookmarkedOnly, null, null, size, offset);
    }

    @Override
    public Mono<Long> countPage(String q, boolean bookmarkedOnly) {
        return countPage(q, bookmarkedOnly, null, null);
    }

    @Override
    public Flux<Media> findPage(String q, boolean bookmarkedOnly, String sort, String format, int size, int offset) {
        StringBuilder sql = new StringBuilder("SELECT * FROM media");
        boolean hasQ = q != null && !q.isBlank();
        boolean hasFormat = format != null && !format.isBlank();
        appendFilters(sql, hasQ, bookmarkedOnly, hasFormat);
        sql.append(" ORDER BY ").append(orderByClause(sort));
        sql.append(" LIMIT :size OFFSET :offset");

        DatabaseClient.GenericExecuteSpec spec = client.sql(sql.toString());
        if (hasQ) {
            spec = spec.bind("q", "%" + escapeLike(q.trim()) + "%");
        }
        if (hasFormat) {
            spec = spec.bind("format", format.trim());
        }
        return spec.bind("size", size).bind("offset", offset)
                .map(this::mapMedia)
                .all();
    }

    @Override
    public Mono<Long> countPage(String q, boolean bookmarkedOnly, String sort, String format) {
        StringBuilder sql = new StringBuilder("SELECT count(*) FROM media");
        boolean hasQ = q != null && !q.isBlank();
        boolean hasFormat = format != null && !format.isBlank();
        appendFilters(sql, hasQ, bookmarkedOnly, hasFormat);
        DatabaseClient.GenericExecuteSpec spec = client.sql(sql.toString());
        if (hasQ) {
            spec = spec.bind("q", "%" + escapeLike(q.trim()) + "%");
        }
        if (hasFormat) {
            spec = spec.bind("format", format.trim());
        }
        return spec.map((row, meta) -> row.get(0, Long.class)).one().defaultIfEmpty(0L);
    }

    /**
     * findPage/countPage 공통 WHERE 조립 — q(filename/alt ILIKE)·bookmarked·format 필터를 AND 결합한다.
     * 정렬·LIMIT 이전에 호출. bookmarked 는 리터럴(true) 이라 바인딩 불필요·인젝션 무관.
     * format 은 바인딩 파라미터(:format)로 처리해 인젝션을 차단한다(M24.1).
     */
    private static void appendFilters(StringBuilder sql, boolean hasQ, boolean bookmarkedOnly, boolean hasFormat) {
        boolean first = true;
        if (hasQ) {
            sql.append(" WHERE (original_filename ILIKE :q ESCAPE '\\' OR alt ILIKE :q ESCAPE '\\')");
            first = false;
        }
        if (bookmarkedOnly) {
            sql.append(first ? " WHERE" : " AND").append(" bookmarked = true");
            first = false;
        }
        if (hasFormat) {
            sql.append(first ? " WHERE" : " AND").append(" format = :format");
        }
    }

    /**
     * sort 파라미터 → ORDER BY 절(화이트리스트 — 임의 컬럼명 주입 차단, M24.1).
     * 허용: new(기본)·old·name·size. 그 외는 기본(new) 으로 폴백.
     */
    private static String orderByClause(String sort) {
        if (sort == null) {
            return "created_at DESC, id DESC";
        }
        return switch (sort.trim().toLowerCase(java.util.Locale.ROOT)) {
            case "old"  -> "created_at ASC, id ASC";
            case "name" -> "original_filename ASC, id ASC";
            case "size" -> "size_bytes DESC, id DESC";
            default     -> "created_at DESC, id DESC"; // "new" 및 미인식값 폴백
        };
    }

    @Override
    public Mono<long[]> countAndSumBytes() {
        return client.sql("SELECT count(*) AS cnt, coalesce(sum(size_bytes), 0) AS total FROM media")
                .map((row, meta) -> new long[]{
                        row.get("cnt", Long.class),
                        row.get("total", Long.class)
                })
                .one()
                .defaultIfEmpty(new long[]{0L, 0L});
    }

    @Override
    public Flux<String> findReferenceTexts() {
        // 글: body·cover_image·og_image 를 한 블롭으로 합쳐 url 부분문자열 매칭(NULL 은 공백으로). 설정: value JSONB
        // 를 text 캐스팅(로고·파비콘·홈빌더 블록 이미지 url 포함). 관리자 아바타: admin_user.avatar TEXT 는
        // 업로드 미디어 URL 을 직접 저장하므로 반드시 포함. 리뷰 판결문·카테고리 설명도 포함(운영자 직접 입력
        // 가능 엣지 + "최대 포괄 누락=오삭제" 불변식, M14-D1).
        String sql = """
                SELECT coalesce(body, '') || ' ' || coalesce(cover_image, '') || ' ' || coalesce(og_image, '') AS ref
                FROM post
                UNION ALL
                SELECT value::text AS ref FROM site_setting
                UNION ALL
                SELECT coalesce(avatar, '') AS ref FROM admin_user WHERE avatar IS NOT NULL
                UNION ALL
                SELECT coalesce(verdict_summary, '') AS ref FROM review_detail WHERE verdict_summary IS NOT NULL
                UNION ALL
                SELECT coalesce(description, '') AS ref FROM category WHERE description IS NOT NULL
                """;
        return client.sql(sql)
                .map((row, meta) -> row.get("ref", String.class))
                .all();
    }

    @Override
    public Mono<Boolean> isReferencedByAnyPost(String url) {
        // url 의 % _ \ 는 리터럴로 취급(escapeLike + ESCAPE '\') — '%' 같은 url 부분문자열 오매칭/주입 방지.
        return client.sql("SELECT 1 FROM post WHERE body LIKE :pattern ESCAPE '\\' LIMIT 1")
                .bind("pattern", "%" + escapeLike(url) + "%")
                .fetch().first()
                .hasElement();
    }

    /**
     * LIKE/ILIKE 와일드카드 이스케이프 — {@code \ % _} 를 리터럴로 취급(쿼리의 ESCAPE '\' 동반).
     * 백슬래시를 먼저 치환해 뒤에 추가되는 이스케이프 백슬래시가 중복 처리되지 않게 한다(PostRepositoryImpl 패턴).
     */
    private static String escapeLike(String input) {
        return input.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    /** Row → Media (template 컨버터 재사용 — JSONB variants 변환 일관). */
    private Media mapMedia(Readable readable) {
        return template.getConverter().read(Media.class, (Row) readable);
    }
}
