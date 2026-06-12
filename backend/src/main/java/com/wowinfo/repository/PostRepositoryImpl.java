package com.wowinfo.repository;

import com.wowinfo.domain.Post;
import org.springframework.data.r2dbc.core.R2dbcEntityTemplate;
import org.springframework.stereotype.Repository;
import reactor.core.publisher.Mono;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * {@link PostRepositoryCustom} 구현 — Spring Data 규약상 {@code <RepositoryName>Impl} 네이밍.
 * R2dbcEntityTemplate 으로 INSERT/UPDATE 를 분기(id 유무)하며, 저장 직전 updated_at 을 now()(UTC)로 세팅.
 */
@Repository
public class PostRepositoryImpl implements PostRepositoryCustom {

    private final R2dbcEntityTemplate template;

    public PostRepositoryImpl(R2dbcEntityTemplate template) {
        this.template = template;
    }

    @Override
    public Mono<Post> saveTouching(Post post) {
        post.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return post.getId() == null
                ? template.insert(post)
                : template.update(post);
    }
}
