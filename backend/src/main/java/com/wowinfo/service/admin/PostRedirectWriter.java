package com.wowinfo.service.admin;

import com.wowinfo.domain.PostRedirect;
import com.wowinfo.repository.PostRedirectRepository;
import com.wowinfo.repository.PostRepository;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * post_redirect 1행 추가 — PUBLISHED 글 slug 변경 시 301 매핑 생성 (api-spec §5.1.2, data-model 부록 C.1).
 * <p>
 * <b>slug ↔ old_slug 동시존재 가드</b>: redirect 의 {@code old_slug} 가 현재 어떤 글의 활성 slug 와
 * 겹치면 그 글 접근이 redirect 로 가로채진다(루프/오접속). 따라서 ① 새 redirect 의 old_slug 와 같은 slug 를
 * 가진 글이 존재하면 추가하지 않고(가드), ② 같은 old_slug 의 기존 redirect 행이 있으면 새로 추가하지 않는다
 * (UNIQUE old_slug 충돌 회피 — 가장 최근 글로 갱신은 redirect.post_id 가 이미 최신을 가리키므로 불필요).
 * 또한 새 slug 가 과거 redirect 의 old_slug 였다면(글이 옛 이름으로 되돌아간 경우) 그 redirect 를 제거해
 * 활성 slug 와 redirect old_slug 가 동시에 존재하지 않게 한다.
 */
@Component
public class PostRedirectWriter {

    private final PostRedirectRepository redirectRepository;
    private final PostRepository postRepository;

    public PostRedirectWriter(PostRedirectRepository redirectRepository, PostRepository postRepository) {
        this.redirectRepository = redirectRepository;
        this.postRepository = postRepository;
    }

    /**
     * {@code oldSlug → postId} redirect 1행을 추가한다(가드 통과 시). 호출 시점에 글 slug 는 이미 새 값으로
     * 바뀌어 있어야 한다(서비스가 save 전/후 순서로 보장 — 여기선 oldSlug 글 존재 여부만 검사).
     */
    public Mono<Void> addRedirect(String oldSlug, Long postId) {
        // ① oldSlug 를 활성 slug 로 쓰는 글이 있으면 redirect 추가 금지(동시존재 가드).
        return postRepository.existsBySlug(oldSlug).flatMap(slugTaken -> {
            if (slugTaken) {
                return Mono.empty();
            }
            // ② 같은 old_slug redirect 가 이미 있으면 중복 추가 금지(UNIQUE 가드).
            return redirectRepository.findByOldSlug(oldSlug).hasElement().flatMap(exists -> {
                if (exists) {
                    return Mono.empty();
                }
                PostRedirect redirect = PostRedirect.builder()
                        .oldSlug(oldSlug)
                        .postId(postId)
                        .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
                        .build();
                return redirectRepository.save(redirect).then();
            });
        });
    }
}
