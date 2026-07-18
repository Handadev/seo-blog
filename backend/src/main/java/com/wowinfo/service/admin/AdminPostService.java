package com.wowinfo.service.admin;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.domain.ReviewDetail;
import com.wowinfo.domain.Tag;
import com.wowinfo.domain.enums.PostLayout;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;
import com.wowinfo.domain.jsonb.QuickSpec;
import com.wowinfo.domain.jsonb.QuickSpecs;
import com.wowinfo.domain.jsonb.ScoreBar;
import com.wowinfo.domain.jsonb.ScoreBars;
import com.wowinfo.domain.jsonb.SpecGroup;
import com.wowinfo.domain.jsonb.SpecTable;
import com.wowinfo.domain.jsonb.StringList;
import com.wowinfo.repository.AdminPostQuery;
import com.wowinfo.repository.AdminPostSort;
import com.wowinfo.repository.AdminUserRepository;
import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.repository.PostRepository;
import com.wowinfo.repository.PostTagRepository;
import com.wowinfo.repository.ReviewDetailRepository;
import com.wowinfo.repository.TagRepository;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.cache.CacheInvalidationService;
import com.wowinfo.service.sanitize.HtmlSanitizer;
import com.wowinfo.service.counting.CountingService;
import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.dto.admin.post.AdminPostSummary;
import com.wowinfo.web.dto.admin.post.DashboardStats;
import com.wowinfo.web.dto.admin.post.PostWriteRequest;
import com.wowinfo.web.dto.admin.post.ReviewInput;
import com.wowinfo.web.dto.admin.post.SlugCheckResponse;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import com.wowinfo.web.mapper.AdminPostMapper;
import com.wowinfo.web.mapper.PostMapper;
import com.wowinfo.web.support.Pagination;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.util.function.Tuple4;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * 관리자 글 CRUD·조회 서비스 (api-spec §5.1, data-model 부록 C.1).
 * <p>
 * 작성/수정 시 본문은 {@link HtmlSanitizer} 권위 게이트를 거치고(§10.1), {@code read_minutes} 를 자동
 * 계산하며(§7.3), 발행 무결성(PUBLISHED→published_at 필수, DRAFT→noindex 강제)·상태전이 부수효과
 * (slug 변경 301 redirect, REVIEW→ARTICLE review_detail 삭제 X-33, PUBLISHED→DRAFT 발행취소)를 강제한다.
 * 발행/수정/삭제 후 {@link CacheInvalidationService} 로 캐시를 무효화한다(§6.1 매트릭스).
 * <p>
 * 쓰기 경로는 {@link TransactionalOperator} 로 묶어 post·review_detail·post_tag·post_redirect 가
 * 원자적으로 반영되게 한다. 캐시 무효화는 트랜잭션 커밋 이후 호출한다(장애 격리는 무효화 서비스가 보장).
 */
@Service
public class AdminPostService {

    private final PostRepository postRepository;
    private final ReviewDetailRepository reviewDetailRepository;
    private final PostTagRepository postTagRepository;
    private final TagRepository tagRepository;
    private final CategoryRepository categoryRepository;
    private final AdminUserRepository adminUserRepository;
    private final HtmlSanitizer htmlSanitizer;
    private final CurrentAdmin currentAdmin;
    private final CacheInvalidationService cacheInvalidation;
    private final CountingService countingService;
    private final TransactionalOperator tx;
    private final PostRedirectWriter redirectWriter;

    public AdminPostService(PostRepository postRepository,
                            ReviewDetailRepository reviewDetailRepository,
                            PostTagRepository postTagRepository,
                            TagRepository tagRepository,
                            CategoryRepository categoryRepository,
                            AdminUserRepository adminUserRepository,
                            HtmlSanitizer htmlSanitizer,
                            CurrentAdmin currentAdmin,
                            CacheInvalidationService cacheInvalidation,
                            CountingService countingService,
                            TransactionalOperator tx,
                            PostRedirectWriter redirectWriter) {
        this.postRepository = postRepository;
        this.reviewDetailRepository = reviewDetailRepository;
        this.postTagRepository = postTagRepository;
        this.tagRepository = tagRepository;
        this.categoryRepository = categoryRepository;
        this.adminUserRepository = adminUserRepository;
        this.htmlSanitizer = htmlSanitizer;
        this.currentAdmin = currentAdmin;
        this.cacheInvalidation = cacheInvalidation;
        this.countingService = countingService;
        this.tx = tx;
        this.redirectWriter = redirectWriter;
    }

    // ─────────────────────────────── 생성 (§5.1.1) ───────────────────────────────

    /**
     * 글 작성 (§5.1.1) — 생성된 {@link PostDetail} 반환.
     * <p>
     * slug 미지정 시 title 기반 자동생성 + 중복 {@code -2} suffix. 본문 살균·read_minutes 계산.
     * REVIEW 면 review 동반 필수(422). PUBLISHED/예약이면 캐시 무효화 동반.
     */
    public Mono<PostDetail> create(PostWriteRequest req) {
        PostType type = parseType(req.type());
        PostStatus status = parseStatus(req.status());
        PostLayout layout = parseLayout(req.layout());
        validateReviewPresence(type, req.review());
        validateReview(req.review());

        if (req.categoryId() == null) {
            throw validation(Map.of("categoryId", "필수입니다."));
        }
        if (req.title() == null || req.title().isBlank()) {
            throw validation(Map.of("title", "필수입니다."));
        }

        String sanitizedBody = htmlSanitizer.sanitize(req.body());
        int readMinutes = ReadingTime.estimate(sanitizedBody);

        return resolveCreateSlug(req.slug(), req.title())
                .flatMap(slug -> currentAdmin.requireId().flatMap(authorId -> {
                    Post post = buildPost(new Post(), req, type, status, layout, slug, sanitizedBody,
                            readMinutes, authorId);
                    Mono<PostDetail> work = postRepository.saveTouching(post)
                            .flatMap(saved -> persistReview(saved, type, req.review())
                                    .then(replaceTags(saved.getId(), req))
                                    .thenReturn(saved))
                            .flatMap(this::assembleDetail);
                    return work.as(tx::transactional)
                            .flatMap(detail -> invalidateIfVisible(detail, null).thenReturn(detail));
                }));
    }

    // ─────────────────────────────── 수정 (§5.1.2) ───────────────────────────────

    /**
     * 글 수정 (§5.1.2) — 전체 갱신. slug 변경(PUBLISHED) 시 post_redirect 1행 추가(301).
     * REVIEW→ARTICLE 전환 시 review_detail 삭제(X-33). updated_at 앱레벨 갱신.
     */
    public Mono<PostDetail> update(Long id, PostWriteRequest req) {
        PostType newType = parseType(req.type());
        PostStatus newStatus = parseStatus(req.status());
        PostLayout layout = parseLayout(req.layout());
        validateReviewPresence(newType, req.review());
        validateReview(req.review());
        if (req.categoryId() == null) {
            throw validation(Map.of("categoryId", "필수입니다."));
        }
        if (req.title() == null || req.title().isBlank()) {
            throw validation(Map.of("title", "필수입니다."));
        }

        String sanitizedBody = htmlSanitizer.sanitize(req.body());
        int readMinutes = ReadingTime.estimate(sanitizedBody);

        return postRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.postNotFound()))
                .flatMap(existing -> resolveUpdateSlug(req.slug(), req.title(), id, existing)
                        .flatMap(slug -> {
                            String oldSlug = existing.getSlug();
                            boolean wasPublished = existing.getStatus() == PostStatus.PUBLISHED;
                            boolean slugChanged = !oldSlug.equals(slug);
                            PostType oldType = existing.getType();

                            // 전체 갱신(작성과 동일 스키마). id·created_at·view_count 는 보존.
                            Post post = buildPost(existing, req, newType, newStatus, layout, slug,
                                    sanitizedBody, readMinutes, existing.getAuthorId());

                            // REVIEW→ARTICLE: review_detail 삭제(X-33). 그 외는 upsert.
                            Mono<Void> reviewWork = (oldType == PostType.REVIEW && newType == PostType.ARTICLE)
                                    ? reviewDetailRepository.deleteByPostId(id)
                                    : upsertReview(id, newType, req.review());

                            // redirect 는 save 이후에 추가해야 한다 — addRedirect 의 동시존재 가드가
                            // oldSlug 를 활성 slug 로 쓰는 글이 없는지 검사하므로, 새 slug 로 UPDATE 된 뒤여야 통과.
                            Mono<Void> redirect = (wasPublished && slugChanged)
                                    ? redirectWriter.addRedirect(oldSlug, id)
                                    : Mono.empty();

                            Mono<PostDetail> work = postRepository.saveTouching(post)
                                    .flatMap(saved -> reviewWork
                                            .then(replaceTags(id, req))
                                            .then(redirect)
                                            .then(assembleDetail(saved)));
                            String oldSlugForCache = slugChanged ? oldSlug : null;
                            return work.as(tx::transactional)
                                    .flatMap(detail -> invalidateIfVisible(detail, oldSlugForCache)
                                            .thenReturn(detail));
                        }));
    }

    // ─────────────────────────────── 삭제 (§5.1.3) ───────────────────────────────

    /** 글 삭제 (§5.1.3) — 하드 삭제(review_detail·post_tag·post_redirect CASCADE). 캐시 purge 동반. */
    public Mono<Void> delete(Long id) {
        return postRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.postNotFound()))
                .flatMap(post -> postRepository.deleteById(id)
                        .as(tx::transactional)
                        .then(categorySlugOf(post.getCategoryId()))
                        .flatMap(catSlug -> cacheInvalidation
                                .onPostMutated(post.getSlug(), catSlug.orElse(null), null, true))
                        // 삭제 자체는 성공했으니 캐시 무효화 결과와 무관하게 완료.
                        .then());
    }

    // ─────────────────────────────── 조회 (§5.1.4·5) ───────────────────────────────

    /**
     * 관리자 글 목록 (§5.1.4) — DRAFT·예약 포함, 상태 파생 필터·제목 검색·정렬·페이징.
     */
    public Mono<PageResponse<AdminPostSummary>> list(String statusRaw, String typeRaw, String category,
                                                     String q, String sortRaw, Integer page, Integer size) {
        AdminPostQuery.AdminStatusFilter statusFilter = parseStatusFilter(statusRaw);
        PostType type = parseTypeNullable(typeRaw);
        AdminPostSort sort = parseAdminSort(sortRaw);
        String qTrim = (q == null || q.isBlank()) ? null : q.trim();

        Pagination pg = Pagination.of(page, size);
        AdminPostQuery query = new AdminPostQuery(statusFilter, type, category, qTrim, sort,
                pg.size(), pg.offset());

        Mono<List<Post>> postsMono = postRepository.findAdminList(query).collectList();
        Mono<Long> countMono = postRepository.countAdminList(query);

        return Mono.zip(postsMono, countMono).flatMap(t -> {
            List<Post> posts = t.getT1();
            long total = t.getT2();
            if (posts.isEmpty()) {
                return Mono.just(PageResponse.of(List.<AdminPostSummary>of(), pg.page(), pg.size(), total));
            }
            return assembleSummaries(posts)
                    .map(content -> PageResponse.of(content, pg.page(), pg.size(), total));
        });
    }

    /** 관리자 글 단건 (§5.1.5) — status 무관(DRAFT 포함) 편집 로드. */
    public Mono<PostDetail> getById(Long id) {
        return postRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.postNotFound()))
                .flatMap(this::assembleDetail);
    }

    /**
     * 프리뷰 조회용 단건 (§4.11) — status 무관(DRAFT 포함), {@code robotsIndex} 강제 false.
     * 글 삭제됨(미존재) → 404 POST_NOT_FOUND. 토큰 검증은 컨트롤러가 선행한다.
     */
    public Mono<PostDetail> previewDetail(Long id) {
        return postRepository.findById(id)
                .switchIfEmpty(Mono.error(ApiException.postNotFound()))
                .flatMap(post -> assembleDetailForceNoIndex(post));
    }

    /** slug 중복 확인 (§7.3) — 가용 여부 + 제안 대체 slug. */
    public Mono<SlugCheckResponse> slugCheck(String slug) {
        return slugCheck(slug, null);
    }

    /**
     * slug 중복 확인 (§7.3) — 가용 여부 + 제안 대체 slug.
     * excludeId 가 주어지면 해당 글(편집 중인 자기 자신)은 충돌에서 제외한다.
     * 임시저장으로 이미 저장된 글이 자신의 slug 를 "이미 사용 중"으로 오탐하던 버그 방지.
     */
    public Mono<SlugCheckResponse> slugCheck(String slug, Long excludeId) {
        if (slug == null || slug.isBlank()) {
            throw validation(Map.of("slug", "필수입니다."));
        }
        String normalized = Slugifier.slugify(slug);
        Mono<Boolean> taken = excludeId != null
                ? postRepository.existsBySlugExcludingId(normalized, excludeId)
                : postRepository.existsBySlug(normalized);
        return taken.flatMap(exists -> {
            if (!exists) {
                return Mono.just(new SlugCheckResponse(true, normalized));
            }
            return uniqueSuffix(normalized, 2)
                    .map(suggestion -> new SlugCheckResponse(false, suggestion));
        });
    }

    /** 대시보드 누적 집계 (§7.3, X-21) — 누적 4값만. */
    public Mono<DashboardStats> dashboardStats() {
        return postRepository.dashboardStats()
                .map(v -> new DashboardStats(v[0], v[1], v[2], v[3]));
    }

    // ─────────────────────────────── 내부: 빌드·검증 ───────────────────────────────

    /** 요청을 엔티티에 반영(생성·수정 공통). id·createdAt·viewCount 는 base 의 값을 보존. */
    private Post buildPost(Post base, PostWriteRequest req, PostType type, PostStatus status,
                           PostLayout layout, String slug, String sanitizedBody, int readMinutes,
                           Long authorId) {
        boolean published = status == PostStatus.PUBLISHED;
        // 발행 무결성: PUBLISHED 면 published_at 필수. DRAFT 는 요청값 유지(예약=미래값).
        // 요청에 발행일이 없으면(편집 시 발행일 미변경) 기존 발행 시각을 보존한다 — 이미 발행된 글을
        // 단순 수정할 때 발행일이 수정 시각으로 덮어써져 공개 화면 상대시간이 "방금 전"으로
        // 잘못 갱신되던 문제 방지. 기존 값도 없으면(최초 발행) now() 로 채운다.
        OffsetDateTime publishedAt = req.publishedAt();
        if (published && publishedAt == null) {
            publishedAt = base.getPublishedAt() != null ? base.getPublishedAt() : OffsetDateTime.now();
        }
        // robots_index: 작성자 의도값을 그대로 저장한다(기본 true). DRAFT 라고 컬럼을 강제 false 로 두지 않는다.
        //
        // [team-fix / 결정] 직전 구현은 DRAFT 면 robots_index=false 를 무조건 강제했는데, 예약 발행 글은
        // 도래 전까지 status=DRAFT 로 머무르고(D-6) 스케줄러 markPublished 는 status 만 PUBLISHED 로
        // 바꿀 뿐 robots_index 를 복원하지 않아, 예약 발행된 모든 글이 영구 noindex 로 공개되는 실버그가 있었다
        // (data-model C.1·api-spec §5.1.1 위반). noindex 강제는 "저장 컬럼"이 아니라 "서빙 경로"의 책임이다:
        // 공개 상세(PostService)는 PUBLISHED 만 서빙하고, DRAFT 미리보기(PostPreviewController)는
        // robotsIndex=false 를 별도 강제하므로, DRAFT 의 저장 컬럼을 false 로 둘 이유가 없다.
        boolean robots = !Boolean.FALSE.equals(req.robotsIndex());

        base.setSlug(slug);
        base.setType(type);
        base.setCategoryId(req.categoryId());
        base.setStatus(status);
        base.setLayout(layout);
        base.setTitle(req.title().trim());
        base.setDek(req.dek());
        base.setBody(sanitizedBody);
        base.setCoverImage(req.coverImage());
        base.setCoverImageAlt(req.coverImageAlt());
        base.setCoverFocusX(validateFocus(req.coverFocusX(), "coverFocusX"));
        base.setCoverFocusY(validateFocus(req.coverFocusY(), "coverFocusY"));
        base.setAuthorId(authorId);
        base.setAuthorName(normalizeAuthorName(req.authorName()));
        base.setReadMinutes(readMinutes);
        if (base.getViewCount() == null) {
            base.setViewCount(0L);
        }
        base.setPublishedAt(publishedAt);
        base.setMetaTitle(req.metaTitle());
        base.setMetaDescription(req.metaDescription());
        base.setOgImage(req.ogImage());
        base.setCanonicalUrl(req.canonicalUrl());
        base.setRobotsIndex(robots);
        return base;
    }

    /**
     * 글별 작성자명 override 정규화(M19.8) — 일반 텍스트라 살균이 아니라 단순 정제다.
     * 제어문자(개행·탭 포함)를 제거하고 trim 한 뒤, 빈문자는 {@code null}(override 없음=author_id 노출)로,
     * 60자 초과는 422 로 거부한다(DB VARCHAR(60) 정합·공개 노출 길이 가드).
     */
    private String normalizeAuthorName(String raw) {
        if (raw == null) {
            return null;
        }
        // 제어문자(C0/C1·DEL) 제거 — 공개 노출 텍스트에 개행/제어문자 유입 차단.
        String cleaned = raw.replaceAll("\\p{Cntrl}", "").trim();
        if (cleaned.isEmpty()) {
            return null;
        }
        if (cleaned.length() > 60) {
            throw validation(Map.of("authorName", "60자 이하여야 합니다."));
        }
        return cleaned;
    }

    /**
     * 커버 포커스 좌표 검증(M21.3) — 0~100(%) 정수만. NULL 은 그대로(중앙=50/50 폴백은 프론트 책임).
     * 범위밖은 422.
     */
    private Integer validateFocus(Integer value, String field) {
        if (value == null) {
            return null;
        }
        if (value < 0 || value > 100) {
            throw validation(Map.of(field, "0 이상 100 이하여야 합니다."));
        }
        return value;
    }

    private void validateReviewPresence(PostType type, ReviewInput review) {
        if (type == PostType.REVIEW && review == null) {
            throw validation(Map.of("review", "type=REVIEW 는 review 가 필수입니다."));
        }
    }

    private void validateReview(ReviewInput review) {
        if (review == null) {
            return;
        }
        BigDecimal score = review.overallScore();
        if (score != null && (score.compareTo(BigDecimal.ZERO) < 0 || score.compareTo(new BigDecimal("5")) > 0)) {
            throw validation(Map.of("review.overallScore", "0 이상 5 이하여야 합니다."));
        }
    }

    /** 신규 review_detail 저장(REVIEW 한정). ARTICLE 이면 무작업. */
    private Mono<Void> persistReview(Post post, PostType type, ReviewInput review) {
        if (type != PostType.REVIEW || review == null) {
            return Mono.empty();
        }
        return reviewDetailRepository.save(toReviewDetail(post.getId(), review).asNew()).then();
    }

    /** 수정 시 review upsert(REVIEW 한정) — 기존 행 있으면 UPDATE, 없으면 INSERT. */
    private Mono<Void> upsertReview(Long postId, PostType type, ReviewInput review) {
        if (type != PostType.REVIEW || review == null) {
            return Mono.empty();
        }
        return reviewDetailRepository.findByPostId(postId)
                .map(existing -> false) // 존재 → UPDATE
                .defaultIfEmpty(true)   // 부재 → INSERT
                .flatMap(isNew -> {
                    ReviewDetail rd = toReviewDetail(postId, review);
                    if (isNew) {
                        rd.asNew();
                    }
                    return reviewDetailRepository.save(rd).then();
                });
    }

    private ReviewDetail toReviewDetail(Long postId, ReviewInput in) {
        return ReviewDetail.builder()
                .postId(postId)
                .overallScore(in.overallScore())
                .verdictTitle(in.verdictTitle())
                .verdictSummary(in.verdictSummary())
                .subjectName(in.subjectName())
                .scoreBars(new ScoreBars(nullSafe(in.scoreBars())))
                .pros(new StringList(nullSafe(in.pros())))
                .cons(new StringList(nullSafe(in.cons())))
                .quickSpecs(new QuickSpecs(nullSafe(in.quickSpecs())))
                .specTable(new SpecTable(nullSafe(in.specTable())))
                .build();
    }

    private static <T> List<T> nullSafe(List<T> in) {
        return in == null ? List.of() : in;
    }

    /** 태그 set 갱신 — tagIds 우선, 없으면 tagNames(즉석 생성). 둘 다 없으면 무작업(기존 유지 아님 — 전체 교체). */
    private Mono<Void> replaceTags(Long postId, PostWriteRequest req) {
        List<Long> ids = req.tagIds();
        if (ids != null && !ids.isEmpty()) {
            return postTagRepository.replaceTags(postId, ids);
        }
        List<String> names = req.tagNames();
        if (names != null && !names.isEmpty()) {
            return resolveTagNames(names)
                    .flatMap(resolvedIds -> postTagRepository.replaceTags(postId, resolvedIds));
        }
        // 명시적으로 빈 배열/누락이면 연결 전체 제거(전체 갱신 의미). 단 둘 다 null 이면 변경 안 함.
        if (ids == null && names == null) {
            return Mono.empty();
        }
        return postTagRepository.replaceTags(postId, List.of());
    }

    /** 태그 이름 → id(없으면 즉석 생성). slug 는 이름을 slugify. */
    private Mono<List<Long>> resolveTagNames(List<String> names) {
        return Flux.fromIterable(names)
                .filter(n -> n != null && !n.isBlank())
                .concatMap(name -> {
                    String trimmed = name.trim();
                    return tagRepository.findByName(trimmed)
                            .map(Tag::getId)
                            .switchIfEmpty(tagRepository.save(
                                            Tag.builder().slug(Slugifier.slugify(trimmed)).name(trimmed).build())
                                    .map(Tag::getId));
                })
                .collectList();
    }

    // ─────────────────────────────── 내부: slug 해소 ───────────────────────────────

    private Mono<String> resolveCreateSlug(String requested, String title) {
        String base = (requested == null || requested.isBlank())
                ? Slugifier.slugify(title)
                : Slugifier.slugify(requested);
        return ensureUnique(base, null, requested != null && !requested.isBlank());
    }

    private Mono<String> resolveUpdateSlug(String requested, String title, Long id, Post existing) {
        String base = (requested == null || requested.isBlank())
                ? Slugifier.slugify(title)
                : Slugifier.slugify(requested);
        // 변경 없으면 그대로.
        if (base.equals(existing.getSlug())) {
            return Mono.just(base);
        }
        return postRepository.existsBySlugExcludingId(base, id).flatMap(exists -> {
            if (!exists) {
                return Mono.just(base);
            }
            // 명시 slug 지정인데 중복 → CONFLICT. 자동생성이면 suffix.
            if (requested != null && !requested.isBlank()) {
                return Mono.error(new ApiException(ErrorCode.CONFLICT, "이미 사용 중인 slug 입니다."));
            }
            return uniqueSuffixExcluding(base, 2, id);
        });
    }

    /**
     * base slug 의 가용성 보장. 명시 slug({@code explicit=true})가 중복이면 409 CONFLICT,
     * 자동생성이면 {@code -2} suffix 부터 가용값을 찾는다.
     */
    private Mono<String> ensureUnique(String base, Long excludeId, boolean explicit) {
        Mono<Boolean> existsMono = (excludeId == null)
                ? postRepository.existsBySlug(base)
                : postRepository.existsBySlugExcludingId(base, excludeId);
        return existsMono.flatMap(exists -> {
            if (!exists) {
                return Mono.just(base);
            }
            if (explicit) {
                return Mono.error(new ApiException(ErrorCode.CONFLICT, "이미 사용 중인 slug 입니다."));
            }
            return (excludeId == null) ? uniqueSuffix(base, 2) : uniqueSuffixExcluding(base, 2, excludeId);
        });
    }

    /** {@code base-n} 형태로 가용 slug 를 찾는다(n=2 부터 증가). */
    private Mono<String> uniqueSuffix(String base, int n) {
        String candidate = base + "-" + n;
        return postRepository.existsBySlug(candidate)
                .flatMap(exists -> exists ? uniqueSuffix(base, n + 1) : Mono.just(candidate));
    }

    private Mono<String> uniqueSuffixExcluding(String base, int n, Long excludeId) {
        String candidate = base + "-" + n;
        return postRepository.existsBySlugExcludingId(candidate, excludeId)
                .flatMap(exists -> exists ? uniqueSuffixExcluding(base, n + 1, excludeId) : Mono.just(candidate));
    }

    // ─────────────────────────────── 내부: 조립·무효화 ───────────────────────────────

    /** Post → PostDetail 조립(관리자/편집 로드). robotsIndex 는 DB값 그대로(DRAFT 는 저장 시 이미 false). */
    private Mono<PostDetail> assembleDetail(Post post) {
        return assembleDetail(post, false);
    }

    /** 프리뷰 조립 — robotsIndex 강제 false(DRAFT noindex 규칙, §4.11). */
    private Mono<PostDetail> assembleDetailForceNoIndex(Post post) {
        return assembleDetail(post, true);
    }

    private Mono<PostDetail> assembleDetail(Post post, boolean forceNoIndex) {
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
                                forceNoIndex));
    }

    /** 관리자 목록 항목 조립 — 카테고리·REVIEW 평점 배치 조회로 N+1 회피, viewCount 버퍼 가산. */
    private Mono<List<AdminPostSummary>> assembleSummaries(List<Post> posts) {
        List<Long> ids = posts.stream().map(Post::getId).toList();
        Mono<Map<Long, Category>> categoriesMono = categoriesByPostCategory(posts);
        Mono<Map<Long, BigDecimal>> scoresMono = postRepository.findOverallScores(ids);

        return Mono.zip(categoriesMono, scoresMono).map(t -> {
            Map<Long, Category> cats = t.getT1();
            Map<Long, BigDecimal> scores = t.getT2();
            List<AdminPostSummary> out = new ArrayList<>(posts.size());
            for (Post p : posts) {
                long dbCount = p.getViewCount() == null ? 0L : p.getViewCount();
                long display = dbCount + countingService.getBuffered(p.getId());
                Category cat = p.getCategoryId() == null ? null : cats.get(p.getCategoryId());
                out.add(AdminPostMapper.toSummary(p, cat, display, scores.get(p.getId())));
            }
            return out;
        });
    }

    private Mono<Map<Long, Category>> categoriesByPostCategory(List<Post> posts) {
        List<Long> categoryIds = posts.stream()
                .map(Post::getCategoryId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        if (categoryIds.isEmpty()) {
            return Mono.just(Map.of());
        }
        return categoryRepository.findAllById(categoryIds)
                .collect(LinkedHashMap::new, (m, c) -> m.put(c.getId(), c));
    }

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

    /** 발행(PUBLISHED) 또는 예약(DRAFT∧미래)이면 캐시 무효화. DRAFT 단순 임시저장은 공개 영향 없어 skip. */
    private Mono<Void> invalidateIfVisible(PostDetail detail, String oldSlug) {
        boolean published = detail.status() == PostStatus.PUBLISHED;
        boolean scheduled = detail.status() == PostStatus.DRAFT
                && detail.publishedAt() != null
                && detail.publishedAt().isAfter(OffsetDateTime.now());
        // 발행 취소(PUBLISHED→DRAFT)도 공개 목록에서 빠지므로 무효화가 필요하다. oldSlug 변경 또는 과거 발행
        // 흔적을 구분하기 어렵고, 무효화는 안전(idempotent)하므로 oldSlug 가 있으면 항상 무효화한다.
        boolean slugChanged = oldSlug != null;
        if (!published && !scheduled && !slugChanged) {
            return Mono.empty();
        }
        String catSlug = detail.category() == null ? null : detail.category().slug();
        return cacheInvalidation.onPostMutated(detail.slug(), catSlug, oldSlug, false);
    }

    /** 카테고리 slug 를 Optional 로 감싸 반환(null-safe — Reactor 는 null 신호를 허용하지 않음). */
    private Mono<Optional<String>> categorySlugOf(Long categoryId) {
        if (categoryId == null) {
            return Mono.just(Optional.empty());
        }
        return categoryRepository.findById(categoryId)
                .map(c -> Optional.ofNullable(c.getSlug()))
                .defaultIfEmpty(Optional.empty());
    }

    // ─────────────────────────────── 내부: enum 파싱 ───────────────────────────────

    private PostType parseType(String raw) {
        if (raw == null || raw.isBlank()) {
            throw validation(Map.of("type", "ARTICLE 또는 REVIEW 여야 합니다."));
        }
        try {
            return PostType.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw validation(Map.of("type", "ARTICLE 또는 REVIEW 여야 합니다."));
        }
    }

    private PostType parseTypeNullable(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return PostType.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw validation(Map.of("type", "ARTICLE 또는 REVIEW 여야 합니다."));
        }
    }

    private PostStatus parseStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            return PostStatus.DRAFT;
        }
        try {
            return PostStatus.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw validation(Map.of("status", "DRAFT 또는 PUBLISHED 여야 합니다."));
        }
    }

    private PostLayout parseLayout(String raw) {
        if (raw == null || raw.isBlank()) {
            return PostLayout.STANDARD;
        }
        try {
            return PostLayout.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw validation(Map.of("layout", "STANDARD 또는 SINGLE 여야 합니다."));
        }
    }

    private AdminPostQuery.AdminStatusFilter parseStatusFilter(String raw) {
        if (raw == null || raw.isBlank()) {
            return AdminPostQuery.AdminStatusFilter.ALL;
        }
        try {
            return AdminPostQuery.AdminStatusFilter.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw validation(Map.of("status", "ALL, PUBLISHED, DRAFT, SCHEDULED 중 하나여야 합니다."));
        }
    }

    private AdminPostSort parseAdminSort(String raw) {
        if (raw == null || raw.isBlank()) {
            return AdminPostSort.LATEST;
        }
        try {
            return AdminPostSort.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw validation(Map.of("sort", "latest, published, views, title 중 하나여야 합니다."));
        }
    }

    private static ApiException validation(Map<String, String> fields) {
        return ApiException.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), fields);
    }
}
