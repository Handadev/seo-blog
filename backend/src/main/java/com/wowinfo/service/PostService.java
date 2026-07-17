package com.wowinfo.service;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.domain.ReviewDetail;
import com.wowinfo.domain.Tag;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;
import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.repository.PostListQuery;
import com.wowinfo.repository.PostRepository;
import com.wowinfo.repository.PostSort;
import com.wowinfo.repository.PostTagRepository;
import com.wowinfo.repository.ReviewDetailRepository;
import com.wowinfo.repository.TagRepository;
import com.wowinfo.repository.AdminUserRepository;
import com.wowinfo.service.counting.CountingService;
import com.wowinfo.service.referrer.Referrer;
import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.dto.PostSummary;
import com.wowinfo.web.dto.PostViewResponse;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import com.wowinfo.web.mapper.PostMapper;
import com.wowinfo.web.support.Pagination;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;
import reactor.util.function.Tuple4;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * 공개 글 목록 서비스 (api-spec §4.1).
 * <p>
 * 입력 파싱(sort/type, 잘못된 값 → 422)·검증(rating+REVIEW 조합, X-18)을 수행하고, 리포지토리 동적
 * 쿼리로 PUBLISHED 발행글을 조회한다. 각 카드의 category 와 REVIEW 별점은 배치 조회로 N+1 을 피한다.
 */
@Service
public class PostService {

    private final PostRepository postRepository;
    private final CategoryRepository categoryRepository;
    private final PostTagRepository postTagRepository;
    private final TagRepository tagRepository;
    private final AdminUserRepository adminUserRepository;
    private final ReviewDetailRepository reviewDetailRepository;
    private final PostSummaryAssembler summaryAssembler;
    private final CountingService countingService;

    public PostService(PostRepository postRepository,
                       CategoryRepository categoryRepository,
                       PostTagRepository postTagRepository,
                       TagRepository tagRepository,
                       AdminUserRepository adminUserRepository,
                       ReviewDetailRepository reviewDetailRepository,
                       PostSummaryAssembler summaryAssembler,
                       CountingService countingService) {
        this.postRepository = postRepository;
        this.categoryRepository = categoryRepository;
        this.postTagRepository = postTagRepository;
        this.tagRepository = tagRepository;
        this.adminUserRepository = adminUserRepository;
        this.reviewDetailRepository = reviewDetailRepository;
        this.summaryAssembler = summaryAssembler;
        this.countingService = countingService;
    }

    /**
     * 글 목록 (§4.1) — 필터·정렬·페이징.
     *
     * @param category nullable 카테고리 slug
     * @param typeRaw  nullable 글 종류 문자열(ARTICLE|REVIEW) — 잘못된 값 422
     * @param tag      nullable 태그 slug
     * @param sortRaw  nullable 정렬 문자열(latest|popular|title|rating) — 잘못된 값 422
     */
    public Mono<PageResponse<PostSummary>> list(String category, String typeRaw, String tag,
                                                String sortRaw, Integer page, Integer size) {
        PostType type = parseType(typeRaw);
        PostSort sort = parseSort(sortRaw);
        // rating 정렬은 type=REVIEW 와 함께만 허용(X-18).
        if (sort == PostSort.RATING && type != PostType.REVIEW) {
            throw ApiException.validation(
                    ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("sort", "rating 정렬은 type=REVIEW 와 함께만 사용할 수 있습니다."));
        }

        Pagination pg = Pagination.of(page, size);
        PostListQuery query = new PostListQuery(category, type, tag, sort, pg.size(), pg.offset());

        Mono<List<Post>> postsMono = postRepository.findPublishedList(query).collectList();
        Mono<Long> countMono = postRepository.countPublishedList(query);

        return Mono.zip(postsMono, countMono)
                .flatMap(tuple -> {
                    List<Post> posts = tuple.getT1();
                    long total = tuple.getT2();
                    if (posts.isEmpty()) {
                        return Mono.just(PageResponse.of(List.<PostSummary>of(), pg.page(), pg.size(), total));
                    }
                    return summaryAssembler.assemble(posts).map(content ->
                            PageResponse.of(content, pg.page(), pg.size(), total));
                });
    }

    /**
     * 인기 랭킹 (§4.4) — view_count DESC, PUBLISHED 발행도래만. {@code {content: PostSummary[]}}.
     *
     * @param limit    1~12(범위 밖 → 422). 기본 10.
     * @param category nullable 카테고리 slug 한정.
     */
    public Mono<List<PostSummary>> ranking(Integer limit, String category) {
        int lim = (limit == null) ? 10 : limit;
        if (lim < 1 || lim > 12) {
            throw ApiException.validation(
                    ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("limit", "1 이상 12 이하여야 합니다."));
        }
        // POPULAR 정렬 = view_count DESC(post_rank_idx). 페이징 없이 상위 lim 건.
        PostListQuery query = new PostListQuery(category, null, null, PostSort.POPULAR, lim, 0L);
        return postRepository.findPublishedList(query).collectList()
                .flatMap(summaryAssembler::assemble);
    }

    /**
     * 글 상세 (§4.2) — PUBLISHED 발행도래 글만. DRAFT·예약·미존재 → 404 POST_NOT_FOUND.
     * <p>
     * tags(post_tag→tag)·author(admin_user)·category·review(REVIEW 한정)를 조립한다. 한글 slug 는
     * 디코딩 상태로 그대로 조회한다(컨트롤러가 path 변수 디코딩).
     */
    public Mono<PostDetail> detail(String slug) {
        return postRepository.findBySlug(slug)
                .filter(this::isPublic)
                .switchIfEmpty(Mono.error(ApiException.postNotFound()))
                .flatMap(this::assembleDetail);
    }

    /**
     * 조회수 +1 기록 (api-spec §4.3) — slug 로 PUBLISHED 글을 찾아 카운팅 버퍼를 올리고 표시값을 반환한다.
     * <p>
     * DRAFT·예약·미존재는 404 POST_NOT_FOUND. 실제 DB UPDATE 는 카운팅 서비스의 플러시 주기에만 발생하고,
     * 여기서는 메모리 버퍼만 올린다(hot row 회피). 응답의 {@code viewCount} = DB {@code view_count} +
     * 버퍼 잔량(방금 올린 +1 포함).
     *
     * @param debounced 컨트롤러가 동일 방문자 디바운스로 판단한 재호출이면 true → 증가 없이 현재 표시값만 반환.
     * @param referrer  분류된 유입 출처(M26) — 조회수와 같은 호출에서 통계 롤업에 함께 반영된다.
     *                  디바운스된 재호출은 증가 자체가 없으므로 {@code null} 이 오며 통계에도 잡히지 않는다(C-4:
     *                  조회수와 통계의 모수가 자동으로 일치).
     */
    public Mono<PostViewResponse> recordView(String slug, boolean debounced, Referrer referrer) {
        return postRepository.findBySlug(slug)
                .filter(this::isPublic)
                .switchIfEmpty(Mono.error(ApiException.postNotFound()))
                .map(post -> {
                    if (!debounced) {
                        // referrer 는 컨트롤러가 항상 채우지만, null 이 와도 조회 기록이 깨지지 않게
                        // (direct) 로 접는다 — 통계 부정확이 조회수 유실보다 낫다.
                        countingService.increment(post.getId(),
                                referrer == null ? Referrer.DIRECT : referrer);
                    }
                    long dbCount = post.getViewCount() == null ? 0L : post.getViewCount();
                    long display = dbCount + countingService.getBuffered(post.getId());
                    return new PostViewResponse(post.getSlug(), display);
                });
    }

    /** 공개 가시성 — status='PUBLISHED' 단독. 예약은 status=DRAFT 유지(D-6/X-3)라 자동 제외된다. */
    private boolean isPublic(Post p) {
        return p.getStatus() == PostStatus.PUBLISHED;
    }

    private Mono<PostDetail> assembleDetail(Post post) {
        Mono<Category> categoryMono = categoryRepository.findById(post.getCategoryId());
        Mono<AdminUser> authorMono = adminUserRepository.findById(post.getAuthorId());
        Mono<List<Tag>> tagsMono = orderedTags(post.getId());
        Mono<ReviewDetail> reviewMono = (post.getType() == PostType.REVIEW)
                ? reviewDetailRepository.findByPostId(post.getId())
                : Mono.empty();

        return Mono.zip(
                        categoryMono.map(Optional::of).defaultIfEmpty(Optional.empty()),
                        authorMono.map(Optional::of).defaultIfEmpty(Optional.empty()),
                        tagsMono,
                        reviewMono.map(Optional::of).defaultIfEmpty(Optional.empty()))
                .map((Tuple4<Optional<Category>, Optional<AdminUser>, List<Tag>, Optional<ReviewDetail>> t) ->
                        PostMapper.toDetail(
                                post,
                                t.getT1().orElse(null),
                                t.getT3(),
                                t.getT2().orElse(null),
                                t.getT4().orElse(null),
                                false)); // 공개 상세는 PUBLISHED 만 → robotsIndex 는 DB값(noindex 강제 없음)
    }

    /** post_tag 연결 순서(tag_id ASC)대로 Tag 조립. */
    private Mono<List<Tag>> orderedTags(Long postId) {
        return postTagRepository.findTagIdsByPostId(postId).collectList()
                .flatMap(tagIds -> {
                    if (tagIds.isEmpty()) {
                        return Mono.just(List.<Tag>of());
                    }
                    return tagRepository.findAllById(tagIds).collectList()
                            .map(tags -> tags.stream()
                                    .sorted(Comparator.comparing(Tag::getId))
                                    .toList());
                });
    }

    private PostType parseType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return PostType.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw ApiException.validation(
                    ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("type", "ARTICLE 또는 REVIEW 여야 합니다."));
        }
    }

    private PostSort parseSort(String raw) {
        if (raw == null || raw.isBlank()) {
            return PostSort.LATEST;
        }
        try {
            return PostSort.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw ApiException.validation(
                    ErrorCode.VALIDATION_FAILED.defaultMessage(),
                    Map.of("sort", "latest, popular, title, rating 중 하나여야 합니다."));
        }
    }
}
