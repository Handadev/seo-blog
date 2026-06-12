package com.wowinfo.repository;

import com.wowinfo.domain.PostTag;
import org.springframework.data.r2dbc.core.R2dbcEntityTemplate;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Repository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.Collection;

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
        Mono<Void> deleted = deleteByPostId(postId).then();
        if (tagIds == null || tagIds.isEmpty()) {
            return deleted;
        }
        return deleted.thenMany(Flux.fromIterable(tagIds).flatMap(tagId -> add(postId, tagId)))
                .then();
    }

    /** 연결 존재 여부. */
    public Mono<Boolean> exists(Long postId, Long tagId) {
        return client.sql("SELECT 1 FROM post_tag WHERE post_id = :postId AND tag_id = :tagId")
                .bind("postId", postId)
                .bind("tagId", tagId)
                .fetch().first()
                .hasElement();
    }
}
