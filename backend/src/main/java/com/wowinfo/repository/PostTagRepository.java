package com.wowinfo.repository;

import com.wowinfo.domain.PostTag;
import com.wowinfo.domain.projection.IdCount;
import org.springframework.data.r2dbc.core.R2dbcEntityTemplate;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Repository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.Collection;
import java.util.List;

/**
 * post_tag — 복합 PK 연결 테이블 (data-model §4.5, 부록 E).
 * <p>
 * R2DBC 가 복합 {@code @Id} 를 지원하지 않아 {@code ReactiveCrudRepository} 대신 커스텀 구현으로 둔다.
 * {@link DatabaseClient} 직접 SQL 로 INSERT/조회/삭제하고, 태그 set 갱신은
 * {@link #replaceTags(Long, Collection)} = "전체 삭제 후 재삽입" 으로 처리한다.
 */
@Repository
public class PostTagRepository {

    private final DatabaseClient client;
    private final R2dbcEntityTemplate template;

    public PostTagRepository(DatabaseClient client, R2dbcEntityTemplate template) {
        this.client = client;
        this.template = template;
    }

    /** post 에 연결된 tag_id 목록. */
    public Flux<Long> findTagIdsByPostId(Long postId) {
        return client.sql("SELECT tag_id FROM post_tag WHERE post_id = :postId")
                .bind("postId", postId)
                .map((row, meta) -> row.get("tag_id", Long.class))
                .all();
    }

    /** tag 에 연결된 post_id 목록(태그별 글 조회). */
    public Flux<Long> findPostIdsByTagId(Long tagId) {
        return client.sql("SELECT post_id FROM post_tag WHERE tag_id = :tagId")
                .bind("tagId", tagId)
                .map((row, meta) -> row.get("post_id", Long.class))
                .all();
    }

    /** 단일 연결 추가(중복 시 무시 — 복합 PK 충돌 방지). */
    public Mono<Void> add(Long postId, Long tagId) {
        return client.sql("""
                        INSERT INTO post_tag (post_id, tag_id) VALUES (:postId, :tagId)
                        ON CONFLICT (post_id, tag_id) DO NOTHING
                        """)
                .bind("postId", postId)
                .bind("tagId", tagId)
                .fetch().rowsUpdated()
                .then();
    }

    /** post 의 모든 태그 연결 삭제. */
    public Mono<Long> deleteByPostId(Long postId) {
        return client.sql("DELETE FROM post_tag WHERE post_id = :postId")
                .bind("postId", postId)
                .fetch().rowsUpdated();
    }

    /**
     * 글의 태그 set 갱신 — 전체 삭제 후 재삽입(부록 E).
     * tagIds 가 비면 전부 삭제만 한다.
     */
    public Mono<Void> replaceTags(Long postId, Collection<Long> tagIds) {
        Mono<Long> deleted = deleteByPostId(postId);
        if (tagIds == null || tagIds.isEmpty()) {
            return deleted.then();
        }
        // 태그당 INSERT(N 왕복) 대신 단일 INSERT-SELECT(unnest) 로 일괄 삽입한다. :tagIds 컬렉션은
        // ARRAY[$1,$2,...] 로 확장된다(reassignTags 의 IN (:sources) 와 동일한 리스트 확장 메커니즘).
        // 복합 PK 중복은 ON CONFLICT DO NOTHING — 컬렉션에 중복이 있어도 안전.
        Mono<Long> inserted = client.sql("""
                        INSERT INTO post_tag (post_id, tag_id)
                        SELECT :postId, t FROM unnest(ARRAY[:tagIds]) AS t
                        ON CONFLICT (post_id, tag_id) DO NOTHING
                        """)
                .bind("postId", postId)
                .bind("tagIds", List.copyOf(tagIds))
                .fetch().rowsUpdated();
        return deleted.then(inserted).then();
    }

    /** 연결 존재 여부. */
    public Mono<Boolean> exists(Long postId, Long tagId) {
        return client.sql("SELECT 1 FROM post_tag WHERE post_id = :postId AND tag_id = :tagId")
                .bind("postId", postId)
                .bind("tagId", tagId)
                .fetch().first()
                .hasElement();
    }

    /**
     * 태그별 연결 글 수 일괄 집계(screen-spec §5.8 "글 수") — 단일 GROUP BY 로 N+1 회피.
     * 상태 무관 전체 연결(관리자는 임시저장·예약 포함 전부를 관리·병합 판단). 연결 0건 태그는 행이 없으므로
     * 서비스가 Map 으로 접고 미존재 키는 0 으로 본다.
     */
    public Flux<IdCount> countPostsGroupedByTag() {
        return client.sql("SELECT tag_id AS id, COUNT(*) AS count FROM post_tag GROUP BY tag_id")
                .map((row, meta) -> new IdCount(
                        row.get("id", Long.class),
                        row.get("count", Long.class)))
                .all();
    }

    // ── 태그 병합(T7.2, worker-taxonomy 소유) ──

    /**
     * 병합 영향 글 수 — source 태그(들)에 연결된 distinct post_id 개수(api-spec §5.5 affectedPosts).
     * target 에만 연결돼 있던 글은 제외(source 기준 집계).
     */
    public Mono<Long> countDistinctPostsByTagIds(Collection<Long> sourceTagIds) {
        if (sourceTagIds == null || sourceTagIds.isEmpty()) {
            return Mono.just(0L);
        }
        return client.sql("SELECT COUNT(DISTINCT post_id) FROM post_tag WHERE tag_id IN (:ids)")
                .bind("ids", List.copyOf(sourceTagIds))
                .map((row, meta) -> row.get(0, Long.class))
                .one();
    }

    /**
     * source 태그(들)를 target 으로 재지정 — 복합 PK 충돌·중복 방지.
     * <p>
     * UPDATE 로 옮기면 한 글이 source 를 둘 이상 가질 때 같은 {@code (post_id, target)} 두 행을 만들어 PK
     * 충돌하므로(단일 UPDATE 의 NOT EXISTS 는 문장 시작 스냅샷으로 평가), INSERT-SELECT + DELETE 2단계로
     * 처리한다: ① source 가 매달린 글마다 target 연결을 {@code ON CONFLICT DO NOTHING} 으로 추가(글당 1행
     * 보장), ② source 행 전부 삭제. 호출측이 단일 트랜잭션으로 묶고, 이후 소스 태그 행 자체를 삭제한다.
     *
     * @return 삭제된 source post_tag 행 수(참고용 — 응답엔 사용 안 함)
     */
    public Mono<Long> reassignTags(Collection<Long> sourceTagIds, Long targetTagId) {
        if (sourceTagIds == null || sourceTagIds.isEmpty()) {
            return Mono.just(0L);
        }
        List<Long> sources = List.copyOf(sourceTagIds);
        // ① source 가 매달린 글마다 target 연결 추가(중복은 DO NOTHING → 글당 정확히 1행).
        Mono<Long> inserted = client.sql("""
                        INSERT INTO post_tag (post_id, tag_id)
                        SELECT DISTINCT pt.post_id, :target
                        FROM post_tag pt
                        WHERE pt.tag_id IN (:sources)
                        ON CONFLICT (post_id, tag_id) DO NOTHING
                        """)
                .bind("target", targetTagId)
                .bind("sources", sources)
                .fetch().rowsUpdated();
        // ② source 행 전부 삭제 → 중복·잔존 0건.
        Mono<Long> deleted = client.sql("DELETE FROM post_tag WHERE tag_id IN (:sources)")
                .bind("sources", sources)
                .fetch().rowsUpdated();
        return inserted.then(deleted);
    }
}
