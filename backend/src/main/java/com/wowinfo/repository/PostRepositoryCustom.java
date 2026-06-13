package com.wowinfo.repository;

import com.wowinfo.domain.Post;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.Map;

/** post 커스텀 영속·동적 조회 — updated_at 앱 레벨 갱신(부록 C.2 (a)안) + 목록 동적 쿼리(§4.1). */
public interface PostRepositoryCustom {

    /**
     * 저장 직전 {@code updatedAt = now()} 를 세팅한 뒤 저장한다.
     * 신규(INSERT)·수정(UPDATE) 공통으로 updated_at 을 현재 시각으로 보증.
     */
    Mono<Post> saveTouching(Post post);

    /**
     * 발행글 목록 조회 (api-spec §4.1) — 동적 필터(category/type/tag)·정렬·페이징.
     * <p>
     * {@code status='PUBLISHED'} 를 항상 강제한다(DRAFT·예약 제외 — 예약은 status=DRAFT 유지, D-6).
     * 존재하지 않는 category/tag slug 는 JOIN 결과가 비어 빈 Flux 가 된다(빈 목록 200).
     */
    Flux<Post> findPublishedList(PostListQuery query);

    /** {@link #findPublishedList} 와 동일 필터의 총 건수(페이징 totalElements 용). */
    Mono<Long> countPublishedList(PostListQuery query);

    /**
     * 주어진 post id 들의 {@code review_detail.overall_score} 배치 조회 (§2.1 overallScore).
     * <p>
     * REVIEW 카드의 별점 표시용. 리뷰가 아니거나 review_detail 이 없는 id 는 결과 맵에서 빠진다(N+1 회피).
     */
    Mono<Map<Long, BigDecimal>> findOverallScores(Collection<Long> postIds);

    /**
     * 검색 (api-spec §4.6) — title·body ILIKE(q) + 태그 필터(tag), PUBLISHED 발행도래만.
     * <p>
     * relevance 정렬은 제목 매칭 우선(MVP). q·tag 중 최소 하나는 채워져 있어야 한다(서비스 검증 후 호출).
     */
    Flux<Post> search(SearchQuery query);

    /** {@link #search} 와 동일 조건의 총 건수(페이징). */
    Mono<Long> countSearch(SearchQuery query);

    /**
     * 조회수 버퍼 배치 반영 (api-spec §4.3, base_concept 7.4) — {@code post.view_count += delta}.
     * <p>
     * 키=postId, 값=누적 증가분. 카운팅 서비스의 플러시 주기마다 호출돼 hot row UPDATE 를 N초당 1회로 모은다.
     * 한 행씩 {@code UPDATE post SET view_count = view_count + :delta WHERE id = :id} 를 순차 실행하고,
     * 실제 갱신된 행 수의 합을 반환한다(삭제된 post 의 delta 는 무시). 빈 맵이면 즉시 0.
     */
    Mono<Long> incrementViewCounts(Map<Long, Long> deltas);

    /**
     * 관리자 글 목록 조회 (api-spec §5.1.4) — DRAFT·예약 포함, 상태 파생 필터·제목 검색·정렬·페이징.
     * <p>
     * 공개 목록과 달리 status 강제가 없고, {@link AdminPostQuery.AdminStatusFilter} 로 상태를 좁힌다.
     * {@code SCHEDULED} 는 {@code status='DRAFT' AND published_at > now()} 파생.
     */
    Flux<Post> findAdminList(AdminPostQuery query);

    /** {@link #findAdminList} 와 동일 필터의 총 건수(페이징). */
    Mono<Long> countAdminList(AdminPostQuery query);

    /** slug 사용 여부(중복 검사). 발행/수정 충돌·slug-check 보조에 사용. */
    Mono<Boolean> existsBySlug(String slug);

    /** 주어진 id 를 제외한 slug 사용 여부(수정 시 자기 자신 제외 중복 검사). */
    Mono<Boolean> existsBySlugExcludingId(String slug, Long excludeId);

    /**
     * 대시보드 누적 집계 한 번에 (api-spec §7.3, X-21) — posts/published/drafts/totalViews.
     * <p>
     * 단일 집계 쿼리로 4값을 반환한다(누적만, delta·기간 제외).
     */
    Mono<long[]> dashboardStats();
}
